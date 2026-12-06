#!/usr/bin/env python3
"""Build crm/data/data.js from the SAP billing-lines export (BillingLines.xlsx).

Usage:  python3 build_data.py [path/to/BillingLines.xlsx]

Everything the CRM shows about sales (history, falling / win-back / cross-sell
signals, repeat cadence, white space, affinity, reorder radar, scorecards and
cross-sell wins) is computed here from the billing lines. CRM workflow records
(needs, offers, samples, tasks, meetings ...) are demo records seeded by the
browser app and kept in localStorage.
"""
import json
import re
import statistics
import sys
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / 'BillingLines.xlsx'
OUT = HERE / 'data' / 'data.js'

COLS = {
    'Distribution Channel': 'ch', 'Division': 'div', 'Sales Person': 'sp',
    'Sale Order Number': 'so', 'Sale Order Creation Date': 'soDay', 'Company Code': 'cc',
    'Sold-to Party Name': 'cuName', 'Sold-to Party Number': 'cu', 'Ship to Party Number': 'shNo',
    'Ship to Party Name': 'shName', 'Delivery Number': 'dl', 'Delivery Date': 'dlDay',
    'Billing Type / Document Type': 'doc', 'Billing Doc. Desc.': 'docDesc', 'Bill No.': 'bill',
    'Inv No': 'inv', 'Inv Date': 'day', 'Delivery Plant': 'plant', 'Line Item No.': 'item',
    'Material No/Code': 'mat', 'Material Description': 'desc', 'QTY': 'qty', 'UOM': 'uom',
    'Rate in INR (Rate X Exchange Rate)': 'rate', 'Taxable Value before Discount in INR': 'gross',
    'Discount Rate': 'discRate', 'Discount Amount': 'disc', 'Taxable Value After Discount in INR': 'net',
    'Freight Charge in INR': 'freight', 'Invoice Amount In INR': 'amt', 'Cancelled Invoice': 'cancel',
    'Material group name': 'mgrp',
}
SALES_DOCS = {'F2', 'CBD2', 'L2'}          # invoices that count as sales
RETURN_DOCS = {'G2', 'CBRE'}               # credit notes and returns, netted off
DOC_NAMES = {'F2': 'Standard invoice', 'CBD2': 'Invoice (CBD2)', 'L2': 'Debit note', 'G2': 'Credit note', 'CBRE': 'Return credit'}

# Product families from the brand word that starts each material description.
CATS = [
    ['UB', 'Ultrabrite', 'ULTRABRITE UB'], ['UK', 'Unikleen', 'UNIKLEEN'], ['GS', 'Getsal', 'GETSAL'],
    ['MS', 'MSP', 'MSP'], ['CD', 'Chemidite', 'CHEMIDITE'], ['FC', 'Foscoat', 'FOSCOAT'],
    ['AQ', 'Aqualac', 'AQUALAC AQUATEX'], ['CN', 'Chemnik', 'CHEMNIK NICKEL ONEPLATE'],
    ['CT', 'Chemtin', 'CHEMTIN'], ['CR', 'Coronib', 'CORONIB'], ['OT', 'Other', ''],
]
WORD2CAT = {w: c for c, _, words in CATS for w in words.split()}

PACK_RX = re.compile(r'^(.*?)\s*-\s*([\d.]+)\s*(LTR|LT|L|KG|KGS|G|GM|ML|NOS|EA|PCS)\.?\s*$')


def split_desc(desc):
    d = re.sub(r'\s+', ' ', str(desc).strip().upper())
    m = PACK_RX.match(d)
    if m:
        unit = {'LT': 'LTR', 'L': 'LTR', 'KGS': 'KG', 'GM': 'G'}.get(m.group(3), m.group(3))
        return m.group(1).strip(' -'), f'{m.group(2)} {unit}'
    return d, ''


def cat_of(product):
    w = re.match(r'[A-Z]+', product)
    return WORD2CAT.get(w.group(0) if w else '', 'OT')


def iso(v):
    if v is None or (isinstance(v, float) and v != v) or pd.isna(v):
        return ''
    return pd.Timestamp(v).strftime('%Y-%m-%d')


def r2(v):
    return round(float(v or 0), 2)


def title(s):
    s = re.sub(r'\s+', ' ', str(s or '').strip()).title()
    return re.sub(r"'S\b", "'s", s)


def person(s):
    s = re.sub(r'\s*\.+\s*$', '', re.sub(r'\s+', ' ', str(s or '').strip()))
    return s.title() if s.isupper() else s


def median(xs):
    return statistics.median(xs) if xs else 0


def main():
    print('Reading', SRC)
    df = pd.read_excel(SRC).rename(columns=COLS)
    df['sp'] = df['sp'].map(lambda v: person(v) if isinstance(v, str) and v.strip() else '')
    df['cu'] = df['cu'].astype(str).str.strip()
    for c in ['day', 'soDay', 'dlDay']:
        df[c] = df[c].map(iso)
    split = df['desc'].map(split_desc)
    df['product'], df['pack'] = split.str[0], split.str[1]
    df['cat'] = df['product'].map(cat_of)
    df['so'] = df['so'].map(lambda v: '' if pd.isna(v) else str(int(v)))
    df['shNo'] = df['shNo'].map(lambda v: '' if pd.isna(v) else str(int(v)))
    df['uom'] = df['uom'].replace({'LE': 'L'})

    live = df[(df['cancel'] == 0) & (df['doc'].isin(SALES_DOCS | RETURN_DOCS))].copy()
    sales = live[live['doc'].isin(SALES_DOCS)]
    data_from, data_to = live['day'].min(), live['day'].max()
    to_d = date.fromisoformat(data_to)
    # Two equal comparison windows: the latest 4 months against the 4 before.
    months = sorted(live['day'].str[:7].unique())
    recent_m, prev_m = months[-4:], months[-8:-4]
    R_FROM, P_FROM = recent_m[0] + '-01', prev_m[0] + '-01'
    mlabel = lambda m: datetime.strptime(m, '%Y-%m').strftime('%b %Y')
    meta = {
        'built': date.today().isoformat(), 'source': SRC.name, 'company': str(df['cc'].mode()[0]),
        'dataFrom': data_from, 'dataTo': data_to, 'months': months,
        'recent': {'from': R_FROM, 'to': data_to, 'label': f'{mlabel(recent_m[0])[:3]}–{mlabel(recent_m[-1])}', 'months': recent_m},
        'prev': {'from': P_FROM, 'to': prev_m[-1] + '-31', 'label': f'{mlabel(prev_m[0])[:3]}–{mlabel(prev_m[-1])}', 'months': prev_m},
        'lines': int(len(df)), 'salesLines': int(len(sales)),
        'docNames': DOC_NAMES,
        'note': 'Sales figures come from the SAP billing-lines export. Cancelled lines, stock transfers (JSTO) and zero-value JVR documents are excluded; credit notes and returns are netted off. CRM records are demo records kept in the browser.',
    }
    live['win'] = (live['day'] >= R_FROM).map({True: 'R', False: 'P'})

    # ---------- products ----------
    products = {}
    for pk, g in live.groupby('product'):
        s = g[g['doc'].isin(SALES_DOCS)]
        products[pk] = {
            'n': pk, 'c': cat_of(pk), 'u': (s['uom'].mode()[0] if len(s) else g['uom'].mode()[0]),
            'g': (g['mgrp'].dropna().mode()[0] if g['mgrp'].notna().any() else ''),
            'rev': r2(g['amt'].sum()), 'qty': r2(s['qty'].sum()), 'cust': int(s['cu'].nunique()),
            'packs': sorted(set(p for p in g['pack'] if p)), 'mat': sorted(set(g['mat'].astype(str)))[:6],
        }

    # ---------- people / owners ----------
    owner_rev = live[live['sp'] != ''].groupby(['cu', 'sp'])['amt'].sum().reset_index()
    owner = owner_rev.sort_values('amt', ascending=False).drop_duplicates('cu').set_index('cu')['sp'].to_dict()
    people = live[live['sp'] != ''].groupby('sp')['amt'].sum().sort_values(ascending=False).index.tolist()

    # ---------- per-account SAP view ----------
    sap = {}
    cust_prod = defaultdict(lambda: defaultdict(float))   # cu -> product -> revenue (whole period)
    cust_cat = defaultdict(lambda: defaultdict(float))
    cust_cat_win = defaultdict(lambda: {'R': defaultdict(float), 'P': defaultdict(float)})
    for cu, g in live.groupby('cu'):
        if cu not in owner:
            continue    # internal transfers / lines with no salesperson at all
        s = g[g['doc'].isin(SALES_DOCS)]
        raw_name = g['cuName'].mode()[0]
        rev_r, rev_p = g.loc[g['win'] == 'R', 'amt'].sum(), g.loc[g['win'] == 'P', 'amt'].sum()
        for pk, v in g.groupby('product')['amt'].sum().items():
            cust_prod[cu][pk] += v
        for (c, w), v in g.groupby(['cat', 'win'])['amt'].sum().items():
            cust_cat[cu][c] += v
            cust_cat_win[cu][w][c] += v
        invoices = []
        for inv, gi in g.sort_values(['day', 'inv', 'item']).groupby('inv', sort=False):
            h = gi.iloc[0]
            invoices.append({
                'no': inv, 'bill': str(h['bill']), 'day': h['day'], 'doc': h['doc'], 'so': h['so'], 'soDay': h['soDay'],
                'dl': str(h['dl']), 'dlDay': h['dlDay'], 'ship': h['shNo'], 'plant': h['plant'], 'sp': h['sp'],
                'l': [[r.product, r.pack, r2(r.qty), r2(r.amt), r2(r.rate), r2(r.freight), r2(r.disc), str(r.mat)]
                      for r in gi.itertuples()],
            })
        invoices.sort(key=lambda i: (i['day'], i['no']))
        ships = g.groupby(['shNo', 'shName'])['amt'].sum().sort_values(ascending=False)
        sales_days = sorted(set(s['day']))
        lead = [(date.fromisoformat(a) - date.fromisoformat(b)).days for a, b in zip(s['day'], s['soDay']) if a and b]
        sap[cu] = {
            'name': title(raw_name), 'owner': owner[cu], 'ch': int(g['ch'].mode()[0]), 'div': int(g['div'].mode()[0]),
            'trader': bool(re.search(r'TRAD|AGENC|DISTRIBUT|SALES|MARKETING|CHEMICAL HOUSE|STORES|SUPPL', raw_name.upper())),
            'ships': [[k[0], title(k[1]), r2(v)] for k, v in ships.items()],
            'rev': r2(g['amt'].sum()), 'revR': r2(rev_r), 'revP': r2(rev_p), 'qty': r2(s['qty'].sum()),
            'inv': int(s['inv'].nunique()), 'sos': int(s.loc[s['so'] != '', 'so'].nunique()),
            'first': sales_days[0] if sales_days else '', 'last': sales_days[-1] if sales_days else '',
            'lead': round(median(lead), 1) if lead else None,
            'freight': r2(s['freight'].sum()),
            'months': {m: r2(v) for m, v in g.groupby(g['day'].str[:7])['amt'].sum().items()},
            'cats': {c: r2(v) for c, v in cust_cat[cu].items() if v > 0},
            'catsR': {c: r2(v) for c, v in cust_cat_win[cu]['R'].items() if v > 0},
            'catsP': {c: r2(v) for c, v in cust_cat_win[cu]['P'].items() if v > 0},
            'invoices': invoices,
        }

    accounts = list(sap)
    print(len(accounts), 'accounts,', len(products), 'products,', len(people), 'salespeople')

    # ---------- signals: falling, win back, cross-sell, what changed ----------
    FALL_FLOOR, WIN_FLOOR, CROSS_FLOOR = 200000, 50000, 25000
    prod_buyers = defaultdict(set)
    for cu in accounts:
        for pk, v in cust_prod[cu].items():
            if v >= CROSS_FLOOR:
                prod_buyers[pk].add(cu)
    by_cu = {cu: g for cu, g in live.groupby('cu')}
    for cu in accounts:
        x = sap[cu]
        rec = {}
        g = by_cu[cu]
        pr = g.groupby(['product', 'win'])['amt'].sum().unstack(fill_value=0)
        for c in 'RP':
            if c not in pr:
                pr[c] = 0
        if x['revP'] >= FALL_FLOOR and x['revR'] < 0.7 * x['revP']:
            drop = (pr['P'] - pr['R']).sort_values(ascending=False)
            rec['fall'] = {'revP': x['revP'], 'revR': x['revR'], 'pct': round((x['revR'] / x['revP'] - 1) * 100),
                           'dropped': [[pk, r2(pr.at[pk, 'P']), r2(pr.at[pk, 'R'])] for pk in drop.index[:4] if drop[pk] > 0]}
        if x['revR'] > 0:
            last = g[g['doc'].isin(SALES_DOCS)].groupby('product')['day'].max()
            w = [[pk, r2(pr.at[pk, 'P']), last.get(pk, '')] for pk in pr.index if pr.at[pk, 'P'] >= WIN_FLOOR and pr.at[pk, 'R'] <= 0]
            if w:
                rec['win'] = sorted(w, key=lambda z: -z[1])[:5]
        mine = {pk for pk, v in cust_prod[cu].items() if v > 0}
        best = {}
        for pk in sorted(mine):
            peers = prod_buyers[pk] - {cu}
            if len(peers) < 5:
                continue
            also = Counter(q for p in peers for q, v in cust_prod[p].items() if v >= CROSS_FLOOR and q not in mine)
            for q, n in also.items():
                share = n / len(peers)
                if n >= 5 and share >= 0.35 and (q not in best or share > best[q][1]):
                    best[q] = [q, round(share, 3), n, len(peers), pk]
        if best:
            rec['cross'] = sorted(best.values(), key=lambda z: (-z[1], -z[2], z[0]))[:5]
        if x['trader']:
            rec['trader'] = True
        x['rec'] = rec
        # what changed: previous window against the recent one
        gs = g[g['doc'].isin(SALES_DOCS)]
        t = [r2(x['revP']), r2(x['revR']), r2(gs.loc[gs['win'] == 'P', 'qty'].sum()), r2(gs.loc[gs['win'] == 'R', 'qty'].sum())]
        cat = {c: [r2(cust_cat_win[cu]['P'].get(c, 0)), r2(cust_cat_win[cu]['R'].get(c, 0))] for c in sorted(set(cust_cat_win[cu]['P']) | set(cust_cat_win[cu]['R']))}
        mv = (pr['R'] - pr['P']).abs().sort_values(ascending=False)
        loc = g.groupby(['shName', 'win'])['amt'].sum().unstack(fill_value=0)
        x['chg'] = {
            't': t, 'cat': cat,
            'inv': [int(gs.loc[gs['win'] == 'P', 'inv'].nunique()), int(gs.loc[gs['win'] == 'R', 'inv'].nunique())],
            'mo': [int(gs.loc[gs['win'] == 'P', 'day'].str[:7].nunique()), int(gs.loc[gs['win'] == 'R', 'day'].str[:7].nunique())],
            'prod': [[pk, r2(pr.at[pk, 'P']), r2(pr.at[pk, 'R'])] for pk in mv.index[:8] if mv[pk] > 0],
            'loc': [[title(k), r2(loc.at[k, 'P'] if 'P' in loc else 0), r2(loc.at[k, 'R'] if 'R' in loc else 0)] for k in loc.index] if len(loc) > 1 else [],
        }

    # ---------- intel: white space ----------
    codes = [c for c, _, _ in CATS]
    main_cat = {cu: max(sap[cu]['cats'], key=sap[cu]['cats'].get) for cu in accounts if sap[cu]['cats']}
    ws = {}
    for cu in accounts:
        x = sap[cu]
        if cu not in main_cat or x['rev'] <= 0:
            continue
        mc, cells = main_cat[cu], {}
        same = [p for p in accounts if p != cu and main_cat.get(p) == mc and sap[p]['rev'] > 0]
        for c in codes:
            if x['cats'].get(c, 0) > 0:
                continue
            comp = [p for p in same if sap[p]['cats'].get(c, 0) > 0]
            if len(comp) < 5:
                continue
            share = median([sap[p]['cats'][c] / sum(sap[p]['cats'].values()) for p in comp])
            pot = min(x['rev'], share * x['rev'] / max(1e-9, 1 - share))
            cells[c] = {'n': len(comp), 'of': len(same), 'share': round(share, 3), 'pot': r2(pot)}
        if cells:
            ws[cu] = {'main': mc, 'cells': cells, 'total': r2(sum(v['pot'] for v in cells.values()))}

    # ---------- intel: affinity ----------
    buyers = {c: {cu for cu in accounts if sap[cu]['cats'].get(c, 0) >= CROSS_FLOOR} for c in codes}
    n_cust = len([cu for cu in accounts if sap[cu]['rev'] >= CROSS_FLOOR])
    catconf, catlift = {}, {}
    for a in codes:
        catconf[a], catlift[a] = {}, {}
        for b in codes:
            if not buyers[a] or not buyers[b] or a == b:
                catconf[a][b] = None
                catlift[a][b] = None
                continue
            conf = len(buyers[a] & buyers[b]) / len(buyers[a])
            catconf[a][b] = round(conf, 3)
            catlift[a][b] = round(conf / (len(buyers[b]) / n_cust), 2)
    first_m = defaultdict(dict)
    for (cu, c), d in sales.groupby(['cu', 'cat'])['day'].min().items():
        if cu in sap:
            first_m[cu][c] = d[:7]
    mi = lambda m: int(m[:4]) * 12 + int(m[5:])
    pairs = defaultdict(list)
    for cu, fm in first_m.items():
        for a, ma in fm.items():
            for b, mb in fm.items():
                if a != b and mb > ma and ma <= months[1]:
                    pairs[(a, b)].append(mi(mb) - mi(ma))
    paths = sorted([[a, b, len(v), round(median(v), 1)] for (a, b), v in pairs.items() if len(v) >= 2], key=lambda p: -p[2])[:12]
    rules = []
    big = {pk: s for pk, s in prod_buyers.items() if len(s) >= 6}
    for a, sa in big.items():
        for b, sb in big.items():
            if a == b:
                continue
            n = len(sa & sb)
            if n < 4:
                continue
            conf = n / len(sa)
            lift = conf / (len(sb) / n_cust)
            if conf >= 0.3 and lift >= 1.5:
                rules.append([a, b, n, round(n / n_cust, 3), round(conf, 3), round(lift, 1), len(sa)])
    rules.sort(key=lambda r: (-r[5] * r[4], -r[2]))
    rules = rules[:80]

    # ---------- intel: reorder radar ----------
    radar = []
    for cu in accounts:
        x = sap[cu]
        days = sorted({i['soDay'] or i['day'] for i in x['invoices'] if i['doc'] in SALES_DOCS})
        if len(days) < 3:
            continue
        gaps = [d for d in ((date.fromisoformat(b) - date.fromisoformat(a)).days for a, b in zip(days, days[1:])) if d > 0]
        if not gaps:
            continue
        med = median(gaps)
        last = max(i['day'] for i in x['invoices'] if i['doc'] in SALES_DOCS)
        since = (to_d - date.fromisoformat(last)).days
        radar.append({'id': cu, 'orders': len(days), 'medGap': round(med), 'last': last, 'since': since,
                      'ratio': round(since / med, 1) if med else 0, 'late': bool(since > 2 * med and since > 30), 'rev': x['rev']})

    def quint(vals, v, rev=False):
        k = sum(1 for z in vals if z < v) / max(1, len(vals))
        q = min(5, int(k * 5) + 1)
        return 6 - q if rev else q
    R = [r['since'] for r in radar]; F = [r['orders'] for r in radar]; M = [r['rev'] for r in radar]
    for r in radar:
        r['r'], r['f'], r['m'] = quint(R, r['since'], True), quint(F, r['orders']), quint(M, r['rev'])
        r['seg'] = ('Champion' if min(r['r'], r['f'], r['m']) >= 4 else 'Loyal' if r['f'] >= 4 and r['r'] >= 3
                    else 'At risk' if r['m'] >= 4 and r['r'] <= 2 else 'Needs attention' if r['r'] <= 2 else 'Steady')

    # ---------- intel: cross-sell wins ----------
    wins = []
    for cu in accounts:
        x = sap[cu]
        before = {c for c, v in x['catsP'].items() if v > 0}
        if not before:
            continue
        for c, v in x['catsR'].items():
            if c not in before and v >= CROSS_FLOOR:
                g = sales[(sales['cu'] == cu) & (sales['cat'] == c)]
                wins.append({'id': cu, 'cat': c, 'rev': r2(v), 'from': sorted(before), 'first': g['day'].min(),
                             'months': int(g['day'].str[:7].nunique()), 'owner': x['owner']})

    # ---------- intel: salesperson scorecard ----------
    score = {}
    radar_by = {r['id']: r for r in radar}
    for sp in people:
        mine = [cu for cu in accounts if sap[cu]['owner'] == sp]
        ordering = [cu for cu in mine if sap[cu]['revR'] > 0]
        cats_per = [len(sap[cu]['catsR']) for cu in ordering]
        score[sp] = {
            'customers': len(ordering), 'accounts': len(mine),
            'revR': r2(sum(sap[cu]['revR'] for cu in mine)), 'revP': r2(sum(sap[cu]['revP'] for cu in mine)),
            'rev': r2(sum(sap[cu]['rev'] for cu in mine)),
            'catsPer': round(sum(cats_per) / len(cats_per), 2) if cats_per else 0,
            'single': sum(1 for n in cats_per if n == 1),
            'ws': r2(sum(max(v['pot'] for v in ws[cu]['cells'].values()) for cu in mine if cu in ws)),
            'late': sum(1 for cu in mine if radar_by.get(cu, {}).get('late')),
            'wins': sum(1 for w in wins if w['owner'] == sp),
            'trend': [r2(sum(sap[cu]['months'].get(m, 0) for cu in mine)) for m in months],
        }

    # ---------- reference lists used by dropdowns ----------
    lookups = {
        'plants': sorted(sales['plant'].dropna().unique().tolist()),
        'yesNo': ['Yes', 'No'], 'yesNoUnknown': ['Yes', 'No', 'Not known'],
        'feasible': ['Yes', 'Yes, with changes', 'No'],
        'freight': ['Ex-works, customer pays freight', 'Freight paid to customer site', 'Freight extra at actuals'],
        'credit': ['Advance', '15 days', '30 days', '45 days', '60 days'],
        'trialResults': ['Accepted', 'Accepted with changes', 'Not accepted', 'Trial pending'],
        'declineReasons': ['Price', 'Quality or performance', 'Moved to a competitor', 'Less business at the customer',
                           'Process or line changed', 'Stocking / credit issue', 'Seasonal', 'Other'],
        'equipment': ['Rack plating line', 'Barrel plating line', 'Continuous strip / wire line', 'Spray pretreatment',
                      'Dip pretreatment', 'Powder coating', 'Wet paint / CED', 'Effluent treatment plant', 'Hot-dip galvanising'],
        'equipmentDetail': {
            'Rack plating line': ['Manual rack', 'Automatic rack', 'Hoist line'],
            'Barrel plating line': ['Horizontal barrel', 'Oblique barrel', 'Mini barrel'],
            'Continuous strip / wire line': ['Wire', 'Strip', 'Tube'],
            'Spray pretreatment': ['3-stage', '5-stage', '7-stage'],
            'Dip pretreatment': ['7-tank', '9-tank', '11-tank'],
            'Powder coating': ['Manual booth', 'Automatic booth'],
            'Wet paint / CED': ['CED', 'Spray paint'],
        },
        'substrates': ['Mild steel', 'Cast iron', 'Zinc die-cast', 'Brass', 'Copper', 'Aluminium', 'Stainless steel', 'Plastics (POP)'],
        'otherChem': ['Acids', 'Caustic / alkalis', 'Solvents', 'Metal salts (commodity)', 'Rust preventive oils', 'Paints', 'ETP chemicals'],
        'packs': ['1 KG', '5 KG', '25 KG', '30 KG', '50 KG', '200 KG', '1 LTR', '5 LTR', '30 LTR', '50 LTR', '200 LTR'],
        'forms': ['Liquid', 'Powder', 'Paste'],
        'reviewers': ['Sales Head', 'Regional Manager'],
        'executives': people,
    }

    # ---------- demo portfolio: applications and attributes ----------
    attrs = {
        'a1': 'Cyanide-free', 'a2': 'RoHS / REACH compliant', 'a3': 'Trivalent (Cr VI-free)', 'a4': 'High salt-spray resistance',
        'a5': 'Bright decorative finish', 'a6': 'Low-temperature operation', 'a7': 'Fast cycle time', 'a8': 'Low foam',
        'a9': 'Biodegradable', 'a10': 'High throwing power', 'a11': 'Ductile deposit', 'a12': 'Easy effluent treatment',
        'a13': 'Ammonia-free', 'a14': 'Phosphate-free', 'a15': 'Long bath life', 'a16': 'Good paint adhesion',
    }
    segs = [['s1', 'Automotive components'], ['s2', 'Fasteners and hardware'], ['s3', 'Sanitaryware and fittings'],
            ['s4', 'Appliances and white goods'], ['s5', 'Steel wire and tube'], ['s6', 'Job-shop electroplating'],
            ['s7', 'Electronics and electricals']]
    apps = [
        ['p1', 'Acid zinc plating', 's2', ['a5', 'a10', 'a13', 'a1'], ['UB', 'GS'], r'ZN|ZINC|ACID'],
        ['p2', 'Alkaline zinc plating', 's1', ['a1', 'a10', 'a11'], ['UB', 'GS'], r'ALK|ZN|CY'],
        ['p3', 'Bright nickel plating', 's3', ['a5', 'a11', 'a15'], ['UB', 'CN', 'GS'], r'NI|NICK'],
        ['p4', 'Decorative chrome', 's3', ['a5', 'a3', 'a2'], ['UB', 'GS'], r'CR|CHROM'],
        ['p5', 'Copper plating', 's7', ['a1', 'a11', 'a10'], ['UB', 'GS'], r'CU|COPPER|CY'],
        ['p6', 'Tin plating', 's7', ['a2', 'a11'], ['CT', 'GS'], r'SN|TIN'],
        ['p7', 'Brass plating', 's3', ['a5'], ['GS', 'UB'], r'BRASS'],
        ['p8', 'Electroless nickel', 's7', ['a15', 'a2'], ['CN'], r'EN|ELECTROLESS'],
        ['p9', 'Trivalent passivation', 's1', ['a3', 'a4', 'a2'], ['MS', 'CD'], r'PASS|TRI|ZN|BLUE|YELLOW|BLACK'],
        ['p10', 'Zinc phosphating', 's4', ['a16', 'a6', 'a12'], ['FC', 'CD'], r'ZN|PHOS'],
        ['p11', 'Iron phosphating', 's4', ['a16', 'a6'], ['FC', 'CD'], r'FE|IRON'],
        ['p12', 'Soak degreasing', 's6', ['a8', 'a9', 'a14', 'a6'], ['UK'], r'.'],
        ['p13', 'Electrocleaning', 's6', ['a7', 'a14'], ['UK'], r'EC|ELEC'],
        ['p14', 'Pickling and derusting', 's5', ['a12', 'a7'], ['UK', 'CD'], r'PICK|DERUST|ACID'],
        ['p15', 'Lacquers and topcoats', 's1', ['a4', 'a2'], ['AQ'], r'.'],
        ['p16', 'Corrosion inhibition and sealing', 's5', ['a4', 'a9'], ['CR', 'MS'], r'.'],
        ['p17', 'Hot-dip galvanising fluxes', 's5', ['a12', 'a15'], ['OT', 'GS'], r'FLUX|ZINC|AMMONIUM'],
    ]
    fam_attr = {'UB': ['a5', 'a10', 'a11', 'a15'], 'UK': ['a8', 'a9', 'a14', 'a6', 'a7'], 'GS': ['a10', 'a15'], 'MS': ['a3', 'a4', 'a2'],
                'CD': ['a4', 'a16', 'a6', 'a3'], 'FC': ['a16', 'a6', 'a12'], 'AQ': ['a4', 'a2'], 'CN': ['a11', 'a15', 'a5'],
                'CT': ['a2', 'a11'], 'CR': ['a4', 'a9'], 'OT': ['a12']}
    for pk, p in products.items():
        marks, h = [], sum(ord(ch) for ch in pk)
        rest = pk[len(pk.split(' ')[0]):] or ' '
        for aid, _, _, _, fams, rx in apps:
            if p['c'] in fams:
                hit = rx == '.' or bool(re.search(rx, rest))
                marks.append([aid, 'B' if hit and p['cust'] >= 3 else 'S' if hit else 'R'])
        fa = fam_attr.get(p['c'], [])
        p['a'] = [a for i, a in enumerate(fa) if (h >> i) % 3 != 0] or fa[:1]
        p['ap'] = marks
    portfolio = {
        'note': 'Demo portfolio: application and attribute marks are illustrative, derived from product family names. Verify with Technical before quoting.',
        'attrs': attrs, 'segs': [{'id': s, 'n': n} for s, n in segs],
        'apps': [{'id': a, 'n': n, 's': s, 'aa': at, 'fam': fams} for a, n, s, at, fams, _ in apps],
    }

    out = {
        'meta': meta, 'cats': [[c, n] for c, n, _ in CATS], 'people': people, 'lookups': lookups,
        'products': products, 'portfolio': portfolio, 'sap': sap,
        'intel': {'ws': ws, 'catconf': catconf, 'catlift': catlift, 'catCount': {c: len(buyers[c]) for c in codes},
                  'paths': paths, 'rules': rules, 'radar': radar, 'wins': wins, 'score': score, 'nCust': n_cust},
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    js = 'window.CRM_DATA = ' + json.dumps(out, separators=(',', ':'), ensure_ascii=False) + ';\n'
    OUT.write_text(js, encoding='utf-8')
    print(f'Wrote {OUT} ({len(js) / 1e6:.1f} MB): falling {sum(1 for c in accounts if "fall" in sap[c]["rec"])}, '
          f'win back {sum(1 for c in accounts if "win" in sap[c]["rec"])}, cross-sell {sum(1 for c in accounts if "cross" in sap[c]["rec"])}, '
          f'white space {len(ws)}, rules {len(rules)}, radar {len(radar)} ({sum(r["late"] for r in radar)} late), wins {len(wins)}')


if __name__ == '__main__':
    main()
