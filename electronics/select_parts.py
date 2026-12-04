"""Rank sourced boards against the motion-lamp reference design and price the BOM."""
import argparse
import json
from pathlib import Path


def blockers(board, target, allow_soldering):
    checks = [
        (board["availability"] == "in_stock", "stock unavailable"),
        (board["firmwareTarget"] == target["firmwareTarget"], "different firmware target"),
        (board["logicMv"] == target["logicMv"], "different logic voltage"),
        (target["adcPin"] in board["adcPins"], "ADC pin unverified for this design"),
        ({target["motionPin"], target["lampPin"]}.issubset(board["gpioPins"]), "GPIO mapping differs"),
        (
            allow_soldering or not target["requiresPresoldered"] or board["presoldered"] is True,
            "pre-soldered headers unavailable or unconfirmed",
        ),
    ]
    return [reason for passed, reason in checks if not passed]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--allow-soldering", action="store_true", help="also consider loose headers")
    args = parser.parse_args()
    catalog = json.loads(Path(__file__).with_name("catalog.json").read_text())
    offers = sorted(catalog["boards"], key=lambda board: (board["pricePaise"], board["id"]))
    evaluated = [
        {**board, "blockers": blockers(board, catalog["target"], args.allow_soldering)}
        for board in offers
    ]
    selected = next((board for board in evaluated if not board["blockers"]), None)
    if selected is None:
        parser.error("No catalog board meets the documented constraints.")
    components = []
    for line in catalog["components"]:
        packs = (line["unitsNeeded"] + line["unitsPerPack"] - 1) // line["unitsPerPack"]
        components.append({**line, "packs": packs, "linePaise": packs * line["packPaise"]})
    print(json.dumps({
        "market": catalog["market"],
        "currency": catalog["currency"],
        "checked": catalog["checked"],
        "selected": selected,
        "offers": evaluated,
        "components": components,
        "listedElectronicsSubtotalPaise": selected["pricePaise"] + sum(
            component["linePaise"] for component in components
        ),
        "excluded": ["shipping", "possible checkout taxes", "5 V source and cabling",
                     "breadboard", "jumpers", "enclosure"],
    }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
