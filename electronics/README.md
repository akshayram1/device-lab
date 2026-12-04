# Device Lab electronics

The reference device is a 5 V motion-sensing path light. Motion in darkness turns on three warm-white LEDs. The controller starts a 120-second hold when it detects motion and keeps resetting the hold while the PIR is high. It ignores the first 60 seconds of PIR output after startup. The lamp keeps running if its own LEDs brighten the ambient sensor.

## Hardware selection and sourced cost

At the checked Indian listings on 4 December 2026, the board selector picks the **₹259 ESP32-C3 Super Mini HW-466A**. The **₹249 HW-466B** uses the same design if loose headers can be soldered. The 3.3 V GPIO matches the PIR output, GPIO4 provides an ADC channel, two other exposed pins handle motion and switching away from C3 boot strapping pins, and the ESP32-C3 is supported by the local firmware emulator. The reference design fixes these requirements so that the recommended board can run the same firmware and pin wiring.

| Buy | Qty | Listed line total | Price source |
| --- | ---: | ---: | --- |
| ESP32-C3 Super Mini HW-466A, soldered | 1 | ₹259.00 | [Hubtronics](https://hubtronics.in/microcontroller-development-boards/esp32-c3-super-mini-soldered?limit=50) |
| HC-SR501 PIR sensor | 1 | ₹64.90 | [Robosap](https://robosap.in/product/hc-sr501-pir-motion-sensor-module/) |
| GL5528 photoresistor | 1 | ₹16.00 | [Robu](https://robu.in/product-category/light-dependant-resistors-ldr/) |
| 2N3904 TO-92 transistor | 1 | ₹6.00 | [Probots](https://probots.co.in/2n3904-npn-transistor-40v-0-2a-to92.html) |
| LED5WAW warm-white 5 mm LED | 3 | ₹22.92 | [DigiKey India](https://www.digikey.in/en/products/filter/led-indication-discrete/2800k/105?s=N4IgjCBcoJwGwyqAxlAZgQwDYGcCmANCAG4B2UALgE4CuhIA9lANrhwAsAzAKxwgC6RAA4UoIAMrUAlqQDmIAL5KgA) |
| 1/4 W resistor assortment | 1 pack | ₹95.00 | [Probots](https://probots.co.in/assorted-resistor-box-1-4-watt.html) |
| 100 nF ceramic capacitor | 1 | ₹1.00 | [Robopro](https://robopro.in/shop/0-1uf-104-ceramic-capacitor/) |
| **Listed electronics subtotal** | | **₹464.82** | |

The subtotal uses seller listing prices at one-device quantities and charges the full resistor pack. Confirm the stock of the listed resistor values, marketplace listing fees, and any additional GST at checkout. Breadboard, wiring, 5 V supply and breakout, enclosure, and shipping are outside this subtotal. With five vendors, a lower checkout total may come from bundling sellers.

```sh
python3 electronics/select_parts.py
python3 electronics/select_parts.py --allow-soldering
```

Other MCU paths for the same use case:

| Candidate | Sourced price | Engineering trade-off |
| --- | ---: | --- |
| 5 V ATmega328PB Nano, USB-C | ₹249 | Can use digital motion and an analog light sensor. It needs its own ADC reference, pin mapping, firmware build and emulator checks. [Hubtronics](https://hubtronics.in/microcontroller-development-boards?order=ASC&sort=p.price) |
| WCH CH32V003F4P6 development board | ₹50, listed sold out | Has a 10-bit ADC, timers, and enough GPIO for this lamp. The listing requires a WCH-LinkE programmer. New pin wiring, firmware and verification would be needed. [Board listing](https://www.etstore.in/products/e9946), [WCH specifications](https://www.wch-ic.com/products/CH32V003.html) |
| WCH CH32V003F4P6 bare chip | ₹29.50, listed out of stock | A candidate for a cost-down custom board. Price excludes its PCB, support components, firmware provisioning, and assembly. [Hubtronics](https://hubtronics.in/integrated-circuits/digital/micro-controllers/ch32v003f4p6) |

## Circuit architecture

```mermaid
flowchart LR
    USB["One regulated 5 V supply"] --> C3["ESP32-C3 Super Mini"]
    USB --> PIR["HC-SR501 motion sensor"]
    USB --> LED["Three LED branches<br/>Each with its own 220 Ω resistor"]
    C3 -->|"3.3 V rail"| DIV["GL5528 + 10 kΩ / 22 kΩ divider<br/>100 nF at ADC node"]
    DIV -->|"GPIO4 / ADC1"| C3
    PIR -->|"3.3 V digital OUT → GPIO7"| C3
    C3 -->|"GPIO10 → 330 Ω"| NPN["2N3904 low-side switch<br/>100 kΩ base pulldown"]
    LED -->|"Common cathode node"| NPN
    C3 --- GND["Common ground"]
    PIR --- GND
    DIV --- GND
    NPN --- GND
```

| Connection | Wiring |
| --- | --- |
| 5 V and ground | Join 5 V supply, board 5V input, PIR VCC, and the three LED branch supply ends. Join all grounds. Keep one 5 V source connected. Disconnect the external 5 V feed before connecting board USB for programming. Confirm the exact carrier revision and header labels before first power. |
| PIR1 | Feed VCC from 5 V and connect OUT to GPIO7. Set the module to repeatable trigger mode `H` and start with its hardware delay at minimum. The real module can keep its output high for several seconds after motion stops. |
| LDR1, R6, R7, C1 | Connect 3V3 → GL5528 → 10 kΩ → ADC node. Connect GPIO4, 22 kΩ to ground, and 100 nF to ground at this node. Shield the sensor from direct LED light. |
| Q1, R4, R5 | GPIO10 → 330 Ω → base. Connect 100 kΩ from base to ground. Emitter goes to ground and collector to the LED cathodes. Confirm E/B/C against the purchased transistor's pinout. |
| D1–D3, R1–R3 | Assemble three parallel branches. For each, connect 5 V → 220 Ω → LED anode and LED cathode to Q1 collector. Each branch has its own resistor. |

Firmware uses calibrated ADC readings averaged over four samples and a 25 ms loop delay. Readings up to 800 mV enter the dark state and readings at or above 1,000 mV leave it. These are starting voltage thresholds. A physical reading at the desired switch-on threshold determines their field calibration. An open photoresistor lead looks dark in this circuit. The analog worst-case check uses a 3.3 V rail at +5%, a shorted LDR, and ±5% divider tolerances.

The low-side 2N3904 keeps LED load current out of GPIO10 and fits on a breadboard. The 330 Ω base path provides drive for the three-branch current in the modeled cases. It and the LEDs consume a portion of the 5 V supply budget. The LEDs here are for orientation lighting. Sources for electrical assumptions include the [Espressif C3 GPIO map](https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-reference/peripherals/gpio.html), [C3 ADC range](https://docs.espressif.com/projects/arduino-esp32/en/latest/api/adc.html), [HC-SR501 module ratings](https://probots.co.in/hc-sr501-pir-motion-detector-sensor-module.html), [GL5528 manufacturer sheet](https://robu.in/wp-content/uploads/2025/02/C11312-1.pdf), [2N3904 manufacturer sheet](https://www.onsemi.com/pdf/datasheet/2n3903-d.pdf), and [LED5WAW datasheet](https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/6634/LED5WAW.pdf).

## Simulate locally

The node script runs ngspice in WebAssembly and produces JSON measurements. The circuit and firmware tests run locally without model credentials. The C++ test exercises the controller header that ships with the firmware. Virtual sensor voltages from ngspice are the inputs for the ESP32-C3 emulator harness.

```sh
npm ci --prefix electronics/simulation
node electronics/simulation/run-spice.mjs > /tmp/device-lab-spice.json

clang++ -std=c++17 -Wall -Wextra -Werror \
  electronics/simulation/controller_test.cpp -o /tmp/device-lab-controller-test
/tmp/device-lab-controller-test
```

The ngspice run measured 550 mV for the dark case and 1,729 mV for daylight, against the firmware's 800 mV and 1,000 mV thresholds. The shorted-sensor corner reached 2,455 mV, within the 2,500 mV model input range. Total modeled LED load current ranged from 14.5 mA to 40.7 mA across the selected corners, with 23.7 mA at nominal conditions. Those currents exclude the development board and PIR.

To compile and test the full firmware on an Apple Silicon Mac, install Arduino CLI and use [Espressif's Arduino core](https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html). Use the `esp-emu` binary **and source tree** from [Espressif's v1.3.0 release](https://github.com/espressif/esp-emulator/releases/tag/v1.3.0). The source includes the Python protocol helper used by the harness.

```sh
arduino-cli core install esp32:esp32@3.3.0 \
  --additional-urls https://espressif.github.io/arduino-esp32/package_esp32_index.json

build_dir="$(mktemp -d)"
arduino-cli compile --fqbn esp32:esp32:esp32c3 \
  --output-dir "$build_dir" electronics/firmware/motion_lamp

python3 electronics/simulation/verify_esp32c3.py \
  --emu esp-emu --source /path/to/esp-emulator-v1.3.0 \
  --firmware "$build_dir/motion_lamp.ino.merged.bin" \
  --spice /tmp/device-lab-spice.json
```

Verified on macOS with Arduino-ESP32 3.3.0 and esp-emu 1.3.0. The firmware compiled to 308,038 bytes of program storage and the eight pin-level checks passed. The native controller test also covered an exact timeout boundary and 32-bit timer wraparound.

The emulator uses the compiled board image and observes GPIO10 while injecting the PIR output on GPIO7 and ngspice's settled voltage on GPIO4. It advances virtual time for startup, daylight, initial motion, retrigger, and timeout. Its measured signal is GPIO state. LED current in the emulator report is the ngspice operating point mapped to that state. The circuit solver models the RC startup, LED current bounds, and reset bias. Its resistance, LED, and transistor models are approximations. Physical acceptance requires the following bench checks.

1. Before applying power, compare the board's 5V, 3V3, GND and GPIO silk with the wiring table, and identify the transistor pinout.
2. With the supply current limited, measure 5 V and 3.3 V, verify the lamp stays dark at startup, and measure the PIR output low and high.
3. Measure GPIO4 in darkness and daylight with the enclosure fitted. Pick switching thresholds from readings at the desired ambient conditions and check the threshold with the LEDs both off and on.
4. Measure current in each LED branch, verify repeat motion extends the timer, and check coverage, false triggers, and the 120-second timeout from the end of the PIR signal.

## Extending Device Lab past this design

```mermaid
flowchart TD
    A["User brief<br/>Use case, constraints and target market"] --> B["Versioned device specification<br/>Behavior and acceptance cases"]
    B --> C["Part data and seller offers<br/>Electrical limits, models, stock, price tiers, source dates"]
    C --> D["Compatibility checks and cost ranking"]
    D --> E["Selected parts and circuit description<br/>Pin mapping, nets, supply budget and firmware target"]
    E --> F["Electrical analysis<br/>ngspice operating points and transients"]
    E --> G["Firmware build and MCU test<br/>Compiled image, pin inputs and observed outputs"]
    F --> G
    F --> H["Verification report<br/>Measurements, source evidence and bench checks"]
    G --> H
    H --> I["Build pack<br/>Parts, wiring, firmware and test report"]
    H --> B
    E -. custom PCB .-> J["Zener / KiCad<br/>Schematic, layout, ERC and DRC"]
    E -. enclosure .-> K["sand3d<br/>Geometry and 3D preview"]
```

Use the model to turn the brief into a proposed device specification and design revision. Keep part identity, datasheet limits, seller terms, and accepted simulation models as attributed data. Use explicit requirements and test cases for ranking and acceptance. A new board needs power, pin and voltage compatibility, a firmware target, and an appropriate verification path. Each new appliance family needs its own load and sensor models and bench criteria.

Anthropic and Diode's three prototypes show a model using CAD and manufacturing checks to revise designs. Diode's earlier testbench scored designs against electrical requirements, which permits multiple valid circuits. Device Lab can reuse that testbench approach and evaluate [Diode's MIT-licensed Zener compiler](https://github.com/diodeinc/pcb) and [reference modules](https://github.com/diodeinc/kicad) for a custom PCB stage. The prototype article is evidence about the workflow. Its physical builds relied on Diode engineers, and full validation was still pending. [BenchCAD 2.1](https://github.com/BenchCAD-org/benchcad-2-main/releases/tag/v2.1) is relevant to the enclosure and CAD evaluation stage. The lamp additionally needs measured voltage, current and timing acceptance cases. [Anthropic prototype study](https://www.anthropic.com/research/claude-electronics-design), [earlier Diode collaboration](https://claude.com/resources/articles/making-claude-a-better-electrical-engineer)

## Codex connection and model discovery

The workbench currently reloads its project file when an external Codex client edits it. The read-only CLI probe discovers the model catalog and supported reasoning efforts from the Mac's installed Codex App Server using its existing sign-in. It does not create a thread or send a model prompt. The desktop workbench does not call this probe or have a model picker yet. [Codex App Server protocol](https://learn.chatgpt.com/docs/app-server)

```sh
python3 electronics/codex_models.py
```

An embedded client can populate its model and effort controls from `model/list` and send the model on `thread/start` and the desired reasoning effort on `turn/start`. Use the account's available model catalog instead of hardcoding model IDs or treating a model-list reply as proof of a successful inference turn. The existing login can support this personal local experiment. For distribution, verify eligibility and use the documented consent-based authorization path for the product. [Sign in with ChatGPT integration](https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server)
