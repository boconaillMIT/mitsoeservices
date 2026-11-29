"""Prepare scoped, reconciled payroll/tuition records without any network or writes.

A separate payroll account-list view is not an exhaustive list of authorized
financial accounts. Category details already returned by the scoped Warehouse
query are evidence of coverage when they reconcile to the posted ledger.
Absent details alone never establish a zero balance on an unlisted account.
"""
import collections
from decimal import Decimal, ROUND_HALF_UP

def cent(value):
    return int((Decimal(str(value)) * 100).quantize(Decimal('1'), rounding=ROUND_HALF_UP))

def prepare(inventory, ledger_rows, salary_rows, tuition_rows, accessible, years, as_of):
    inv = {'rows': inventory}
    tuitionGL = {'422303', '422304', '422306', '422310'}
    kindFor = lambda gl: 'salary' if gl.startswith('400') else 'tuition' if gl in tuitionGL else None
    ledger = {tuple(r[:3]): cent(r[3]) for r in ledger_rows if kindFor(r[2])}
    if len(ledger) != sum((bool(kindFor(r[2])) for r in ledger_rows)):
        raise ValueError('Duplicate ledger aggregate')
    data = {'salary': salary_rows, 'tuition': tuition_rows}
    allowed = {r['account']: r for r in inventory}
    if len(allowed) != len(inventory):
        raise ValueError('Duplicate account inventory')
    sums = {k: collections.defaultdict(Decimal) for k in data}
    detail = {k: collections.defaultdict(list) for k in data}
    for kind, rows in data.items():
        for r in rows:
            if kindFor(r['GL_ACCOUNT']) != kind:
                continue
            a = r['ACCOUNT']
            period = r['FISCAL_PERIOD']
            key = (a, period, r['GL_ACCOUNT'])
            if a not in allowed or r['PROFIT_CENTER'].removeprefix('P') != allowed[a]['profitCenter'].removeprefix('P'):
                raise ValueError('Unapproved account or profit center')
            if len(period) != 6 or not period.isdigit() or int(period[:4]) not in years or (not 1 <= int(period[4:]) <= 16):
                raise ValueError('Invalid fiscal period')
            sums[kind][key] += Decimal(str(r['AMOUNT']))
            detail[kind][a, int(period[:4])].append(r)
    bad = {k: set() for k in data}
    for kind in data:
        for key in set(sums[kind]) | {v for v in ledger if kindFor(v[2]) == kind}:
            if cent(sums[kind].get(key, 0)) != ledger.get(key, 0) or (int(key[1][4:]) > 12 and (cent(sums[kind].get(key, 0)) or ledger.get(key, 0))):
                bad[kind].add((key[0], int(key[1][:4])))
    records = []
    counts = collections.Counter()
    holds = []
    for a in inv['rows']:
        for year in years:
            ac = a['account']
            status = {k: (ac in accessible or bool(detail[k][ac, year])) and (ac, year) not in bad[k] for k in data}
            people = {}
            totals = {}
            for kind in data:
                if not status[kind]:
                    continue
                for r in detail[kind][ac, year]:
                    if not r['MIT_ID'] or len(r['MIT_ID']) != 9 or (not r['MIT_ID'].isdigit()) or (not r['FULL_NAME']):
                        raise ValueError('Invalid payroll identity')
                    if r['PROFIT_CENTER'].removeprefix('P') != a['profitCenter'].removeprefix('P'):
                        raise ValueError('Account ownership changed')
                    period = int(r['FISCAL_PERIOD'][4:])
                    amt = Decimal(r['AMOUNT'])
                    if period > 12:
                        if amt:
                            raise ValueError('Unverified closing adjustment')
                        continue
                    p = people.setdefault(r['MIT_ID'], {'mitId': r['MIT_ID'], 'name': r['FULL_NAME'], 'months': {}})
                    m = p['months'].setdefault(period, {'salary': Decimal(0), 'tuition': Decimal(0)})
                    m[kind] += amt
                expected = sum((v for (account, period, gl), v in ledger.items() if account == ac and period[:4] == str(year) and (kindFor(gl) == kind)))
                actual = sum((cent(m[kind]) for p in people.values() for m in p['months'].values()))
                if actual != expected:
                    status[kind] = False
                    holds.append([ac, year, kind, 'Person/month rounding does not reconcile'])
                totals[kind] = expected
            if not any(status.values()):
                counts['unloadedAccountYears'] += 1
                continue
            rows = []
            for p in people.values():
                months = []
                for period, m in sorted(p['months'].items()):
                    values = {k: cent(m[k]) / 100 if status[k] else None for k in data}
                    if any((v is not None and v != 0 for v in values.values())):
                        months.append({'period': period, **values})
                if months:
                    rows.append({'mitId': p['mitId'], 'name': p['name'], 'months': months})
            record = {'schema': 1, 'unit': 'aeroastro', 'account': ac, 'profitCenter': a['profitCenter'].removeprefix('P'), 'fiscalYear': year, 'asOf': as_of, 'basis': 'financial-posting-period', 'coverage': {k: {'state': 'verified', 'source': ('PAYROLL_EDACCA_DETAIL' if k == 'salary' else 'PAYROLL_STUDENT_TUITION') + '; reconciled by account, GL and fiscal period to posted expenses', 'postedTotal': totals[k] / 100} if status[k] else {'state': 'not-loaded'} for k in data}, 'people': rows}
            for k in data:
                if status[k]:
                    counts[k + 'VerifiedAccountYears'] += 1
                else:
                    counts[k + 'UnloadedAccountYears'] += 1
            records.append(record)
    return (records, dict(counts), holds)
