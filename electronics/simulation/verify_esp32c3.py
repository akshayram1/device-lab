"""Drive actual firmware at the GPIO/ADC boundary with Espressif's TCP protocol."""
import argparse
import json
from pathlib import Path
import socket
import struct
import subprocess
import sys
import tempfile
import time


MOTION, AMBIENT, LAMP = 7, 4, 10
NS = 1_000_000_000


def read_message(stream):
    header = stream.read(4)
    if len(header) != 4:
        raise RuntimeError("Emulator disconnected while reading the frame size")
    size = struct.unpack("<I", header)[0]
    if not 2 <= size <= 256 * 1024:
        raise RuntimeError(f"Invalid frame size from emulator: {size}")
    frame = stream.read(size)
    if len(frame) != size:
        raise RuntimeError("Emulator disconnected while reading a frame")
    topic_size = struct.unpack_from("<H", frame)[0]
    if topic_size + 2 > size:
        raise RuntimeError("Invalid topic size from emulator")
    return frame[2 + topic_size:]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--emu", required=True, help="esp-emu 1.3.0 executable")
    parser.add_argument("--source", required=True, type=Path, help="esp-emulator v1.3.0 source")
    parser.add_argument("--firmware", required=True, type=Path, help="merged flash image")
    parser.add_argument("--spice", required=True, type=Path, help="run-spice.mjs JSON results")
    args = parser.parse_args()
    sys.path.insert(0, str(args.source.resolve() / "tools"))
    from cosim_tcp import wire

    circuit = json.loads(args.spice.read_text())
    dark_mv = round(circuit["dark"]["adcMv"])
    bright_mv = round(circuit["daylight"]["adcMv"])
    with socket.socket() as port_reservation:
        port_reservation.bind(("127.0.0.1", 0))
        port = port_reservation.getsockname()[1]
    command = [
        args.emu, "--chip", "esp32c3", "--firmware", str(args.firmware.resolve()),
        "--cosim-tcp", f"127.0.0.1:{port}",
    ]
    with tempfile.TemporaryFile() as log, subprocess.Popen(
        command, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT
    ) as emulator:
        try:
            with wire.connect(port) as connection, connection.makefile("rb") as stream:
                connection.settimeout(90)
                wire.send(connection, wire.register(
                    "device-lab",
                    wire.gpio_claim(1 << MOTION, 1 << LAMP),
                    wire.analog_claim(AMBIENT),
                    wire.time_claim(),
                ))
                ack = read_message(stream)
                accepted, reason = wire.accepted(ack)
                if not accepted:
                    raise RuntimeError(f"Emulator rejected the pin/clock claims: {reason}")
                state = bool(wire.pin_levels(ack) & (1 << LAMP))
                now_ns = wire.decode(ack).get(wire.SIM_TIME, 0)

                def advance(seconds, motion, ambient_mv):
                    nonlocal state, now_ns
                    duration_ns = round(seconds * NS)
                    target_ns = now_ns + duration_ns
                    wire.send(connection, wire.gpio_drive(now_ns, MOTION, motion))
                    wire.send(connection, wire.analog_drive(now_ns, AMBIENT, ambient_mv))
                    wire.send(connection, wire.time_grant(duration_ns))
                    changes = []
                    deadline = time.monotonic() + 90
                    while time.monotonic() < deadline:
                        payload = read_message(stream)
                        edge = wire.gpio_level(payload)
                        if edge is not None and edge[0] == LAMP and edge[1] != state:
                            state = edge[1]
                            changes.append(state)
                        elapsed = wire.time_waiting(payload)
                        if elapsed is not None and elapsed + 1_000_000 >= target_ns:
                            now_ns = elapsed
                            return changes
                    raise TimeoutError(f"Emulated clock did not reach {target_ns / NS:.3f} s")

                # The protocol reports a high-impedance pad as high before pinMode.
                # Let firmware drive it first. SPICE covers physical reset bias.
                advance(0.5, False, bright_mv)
                if state:
                    raise AssertionError("GPIO10 did not drive low after initialization")

                steps = [
                    ("warm-up ignores motion", 2, True, dark_mv, False, []),
                    ("daylight blocks motion", 63, True, bright_mv, False, []),
                    ("darkness without motion", 1, False, dark_mv, False, []),
                    ("warm light on with motion in darkness", 1, True, dark_mv, True, [True]),
                    ("bright sensor while lit", 60, False, bright_mv, True, []),
                    ("repeat motion refreshes hold", 1, True, bright_mv, True, []),
                    ("still lit after a further 119 seconds", 119, False, bright_mv, True, []),
                    ("off after holding for 120 seconds", 2, False, bright_mv, False, [False]),
                ]
                for label, seconds, motion, ambient_mv, expected, expected_edges in steps:
                    changes = advance(seconds, motion, ambient_mv)
                    if state != expected or changes != expected_edges:
                        raise AssertionError(f"{label}: GPIO{LAMP}={state}, edges={changes}")
                    current = circuit["lamp_on" if state else "daylight"]["ledMa"]
                    print(f"{now_ns / NS:.3f} s  {label} | GPIO{LAMP}={int(state)} | {current:.2f} mA modeled")
        except (Exception, SystemExit):
            log.seek(0)
            print(log.read().decode(errors="replace")[-5000:], file=sys.stderr)
            raise
        finally:
            if emulator.poll() is None:
                emulator.terminate()
                try:
                    emulator.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    emulator.kill()


if __name__ == "__main__":
    main()
