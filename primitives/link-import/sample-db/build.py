"""Build a fresh offline sample using only Python's standard library."""
import argparse
from pathlib import Path
import sqlite3

parser = argparse.ArgumentParser()
parser.add_argument('--output', type=Path, default=Path(__file__).with_name('ah-bakes.sqlite'))
args = parser.parse_args()
if args.output.exists():
    parser.error('Output exists. Choose a fresh --output path to preserve your working copy.')
with sqlite3.connect(args.output) as db:
    db.executescript(Path(__file__).with_name('seed.sql').read_text())
print(args.output.resolve())
