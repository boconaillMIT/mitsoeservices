"""Package the reviewed browser-helper source; contains no financial data."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parent.parent
with ZipFile(root / 'public/mit-soe-payment-form-helper.zip', 'w', ZIP_DEFLATED) as archive:
    for name in ('manifest.json', 'background.js', 'fill.js'):
        archive.write(root / 'tools/payment-form-helper' / name, name)
