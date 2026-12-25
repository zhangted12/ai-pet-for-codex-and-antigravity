import argparse
import math
import os
import sys
from pathlib import Path

from .daemon import PROVIDERS, run


def main():
    parser = argparse.ArgumentParser(description="Collect AI desktop pet quota state.")
    default_output = Path.home() / ".cache" / "ai-pet" / "quota.json"
    parser.add_argument("--once", action="store_true", help="write one snapshot and exit")
    parser.add_argument("--interval", type=float, default=60, help="poll interval in seconds (default: 60)")
    parser.add_argument("--output", type=Path, default=os.environ.get("AI_PET_STATE_FILE", str(default_output)))
    parser.add_argument("--providers", nargs="+", choices=tuple(PROVIDERS), default=tuple(PROVIDERS))
    args = parser.parse_args()
    if not math.isfinite(args.interval) or args.interval <= 0:
        parser.error("--interval must be a finite positive number")
    try:
        run(once=args.once, interval=args.interval, output=args.output.expanduser(), providers=args.providers)
    except OSError as error:
        print(f"ai-pet-collector: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
