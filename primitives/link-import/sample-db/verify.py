"""Verify the shipped file on a copy, then compare two independent rebuilds."""
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parent

def verify(path):
    with sqlite3.connect(path) as db:
        assert db.execute('PRAGMA integrity_check').fetchall() == [('ok',)]
        assert db.execute('PRAGMA foreign_key_check').fetchall() == []
        assert db.execute('SELECT product_id, price_sen, unit, quantity_per_unit, stock_quantity FROM published_catalogue').fetchall() == [
            ('22222222-2222-4222-8222-222222222222', 2800, 'box', 10, None)]
        assert db.execute('SELECT proposed_price_sen, status FROM private_import_revisions').fetchall() == [(3000, 'pending_review')]
        public_columns = [row[1] for row in db.execute('PRAGMA table_info(published_catalogue)')]
        assert 'price_evidence' not in public_columns and 'source_url' not in public_columns
        snapshot = list(db.iterdump())
        db.execute("UPDATE products SET status = 'unpublished'")
        assert db.execute('SELECT count(*) FROM published_catalogue').fetchone() == (0,)
        db.rollback()
        db.execute("UPDATE shops SET status = 'unpublished'")
        assert db.execute('SELECT count(*) FROM published_catalogue').fetchone() == (0,)
        db.rollback()
        return snapshot

with tempfile.TemporaryDirectory(prefix='wakilku-sample-') as folder:
    folder = Path(folder)
    copied = folder / 'copy.sqlite'
    shutil.copyfile(root / 'ah-bakes.sqlite', copied)
    expected = verify(copied)
    for name in ('rebuild-a.sqlite', 'rebuild-b.sqlite'):
        rebuilt = folder / name
        subprocess.run([sys.executable, str(root / 'build.py'), '--output', str(rebuilt)], check=True, capture_output=True)
        assert verify(rebuilt) == expected
print('PASS: fresh-copy integrity and foreign keys; public RM28 box/10; private RM30; product/shop withdrawal; two rebuilds match schema and rows.')
