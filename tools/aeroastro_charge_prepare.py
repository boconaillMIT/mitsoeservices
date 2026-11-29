"""Prepare scoped, documented payroll/tuition records without any network or writes.

A separate payroll account-list view is not an exhaustive list of authorized
financial accounts. Category details already returned by the scoped Warehouse
query are evidence of individual charges. Ledger differences are retained separately.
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
    differences = collections.defaultdict(list)
    posted_totals = collections.defaultdict(int)
    for (account, period, gl), amount in ledger.items():
        posted_totals[account, int(period[:4]), kindFor(gl)] += amount
    for key in sorted(set(ledger) | set(sums['salary']) | set(sums['tuition'])):
        account, period, gl = key
        kind = kindFor(gl)
        reported, posted = cent(sums[kind].get(key, 0)), ledger.get(key, 0)
        if reported != posted:
            differences[account, int(period[:4]), kind].append({'period': int(period[4:]), 'gl': gl, 'detail': reported/100, 'posted': posted/100, 'difference': (posted-reported)/100})
    records = []
    counts = collections.Counter()
    holds = []
    for a in inv['rows']:
        for year in years:
            ac = a['account']
            status = {k: ac in accessible or bool(detail[k][ac, year]) for k in data}
            people = {}
            totals = {}
            coverage = {}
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
                    p = people.setdefault(r['MIT_ID'], {'mitId': r['MIT_ID'], 'name': r['FULL_NAME'], 'months': {}})
                    m = p['months'].setdefault(period, {'salary': Decimal(0), 'tuition': Decimal(0)})
                    m[kind] += amt
                expected = posted_totals[ac, year, kind]
                actual = sum((cent(m[kind]) for p in people.values() for m in p['months'].values()))
                totals[kind] = actual
                items = differences[ac, year, kind]
                source = 'PAYROLL_EDACCA_DETAIL' if kind == 'salary' else 'PAYROLL_STUDENT_TUITION'
                if not items and actual == expected:
                    coverage[kind] = {'state':'verified','source':source+'; reconciled by account, GL and fiscal period to posted expenses','postedTotal':expected/100}
                else:
                    if sum(cent(i['difference']) for i in items) != expected-actual: raise ValueError('Person/month rounding requires separate reconciliation')
                    coverage[kind] = {'state':'documented','source':source+'; named entries by financial posting period','detailTotal':actual/100,'reconciliation':{'postedTotal':expected/100,'difference':(expected-actual)/100,'items':items}}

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
            record = {'schema':2,'unit':'aeroastro','account':ac,'profitCenter':a['profitCenter'].removeprefix('P'),'fiscalYear':year,'asOf':as_of,'basis':'financial-posting-period','coverage':{k:coverage.get(k,{'state':'not-loaded'}) for k in data},'people':rows}
            for k in data:
                if status[k]:
                    counts[k + ('VerifiedAccountYears' if coverage[k]['state']=='verified' else 'DocumentedAccountYears')] += 1
                else:
                    counts[k + 'UnloadedAccountYears'] += 1
            records.append(record)
    return (records, dict(counts), holds)
