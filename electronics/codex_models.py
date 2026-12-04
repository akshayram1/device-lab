"""Report the local Codex model catalog without creating a chat or running a prompt."""
import argparse
import json
import signal
import subprocess


def request(process, request_id, method, params):
    process.stdin.write(json.dumps({"id": request_id, "method": method, "params": params}) + "\n")
    process.stdin.flush()
    for line in process.stdout:
        message = json.loads(line)
        if message.get("id") == request_id:
            if "error" in message:
                raise RuntimeError(f"{method} returned RPC error {message['error']['code']}")
            return message["result"]
    raise RuntimeError(f"Codex exited before replying to {method}")


def model_catalog(codex):
    with subprocess.Popen(
        [codex, "app-server", "--listen", "stdio://"],
        text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
    ) as process:
        try:
            request(process, 1, "initialize", {"clientInfo": {
                "name": "device-lab", "title": "Device Lab", "version": "0.1.0",
            }})
            process.stdin.write('{"method":"initialized"}\n')
            process.stdin.flush()
            signed_in = request(process, 2, "account/read", {"refreshToken": False})
            account = signed_in.get("account") or {}
            models = []
            cursor = None
            request_id = 3
            while True:
                result = request(
                    process, request_id, "model/list", {"includeHidden": False, "cursor": cursor}
                )
                models.extend({
                    key: entry[key]
                    for key in ("id", "model", "displayName", "isDefault",
                                "defaultReasoningEffort", "supportedReasoningEfforts")
                    if key in entry
                } for entry in result["data"])
                cursor = result.get("nextCursor")
                if not cursor:
                    break
                request_id += 1
            return {"accountType": account.get("type"), "models": models}
        finally:
            if process.poll() is None:
                process.terminate()


def timed_out(_signal, _frame):
    raise TimeoutError("Codex model discovery did not finish in 30 seconds")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--codex", default="codex", help="path to an installed Codex CLI")
    args = parser.parse_args()
    signal.signal(signal.SIGALRM, timed_out)
    signal.alarm(30)
    try:
        print(json.dumps(model_catalog(args.codex), indent=2))
    finally:
        signal.alarm(0)


if __name__ == "__main__":
    main()
