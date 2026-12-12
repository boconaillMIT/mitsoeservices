"""Reject incomplete Netlify archives before publishing (no credentials needed)."""
import argparse
import stat
import zipfile


def check_archive(filename):
    with zipfile.ZipFile(filename) as archive:
        names = set(archive.namelist())
        for entry in archive.infolist():
            if stat.S_ISLNK(entry.external_attr >> 16):
                raise ValueError(f'{filename}: linked path cannot be deployed: {entry.filename}')
        for module in ('jose', '@netlify/blobs'):
            required = f'node_modules/{module}/package.json'
            if required not in names:
                raise ValueError(f'{filename}: missing packaged dependency: {module}')
        if '___netlify-entry-point.mjs' not in names:
            raise ValueError(f'{filename}: missing Netlify entry point')
    return True


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archives', nargs='+')
    for filename in parser.parse_args().archives:
        check_archive(filename)
        print(f'Verified archive: {filename}')
