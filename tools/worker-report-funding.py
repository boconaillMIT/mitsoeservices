"""FY27 net new funding: revenue/transfers plus budget allocations, excluding carryforward."""
from decimal import Decimal
from . import core

def funding(period):
    sql="""
WITH carry AS (
 SELECT b.COST_COLLECTOR_KEY,SUM(NVL(b.BASE_AMOUNT,0)+NVL(b.NON_BASE_AMOUNT,0)) AS CARRY
 FROM WAREUSER.BUDGET_TRANSACTION_DETAIL b
 JOIN WAREUSER.GL_ACCOUNT_REPORT g ON g.GL_ACCOUNT_KEY=b.GL_ACCOUNT_KEY
 WHERE b.FISCAL_YEAR=:fy AND b.TIME_MONTH_KEY<=:period AND b.BUDGET_DOCUMENT_TYPE_KEY='CCF'
 AND b.BUDGET_DOCUMENT_STATUS_CODE='C' AND g.REPORT_TYPE_CODE='CEMIT-0'
 AND g.LEVEL1_CATEGORY<>'Principal' AND g.IS_SETTLEMENT_ACCOUNT='N'
 AND g.GL_ACCOUNT_ID NOT IN ('800600','800601','800602','800603','800701')
 GROUP BY b.COST_COLLECTOR_KEY
), amounts AS (
 SELECT cc.COST_COLLECTOR_ID AS ACCOUNT,cc.COST_COLLECTOR_KEY,
 SUM(NVL(ss.TOTAL_INSTITUTE_BUDGET,0)) AS BUDGET,
 SUM(CASE WHEN gl.LEVEL2_CATEGORY='Revenue' AND gl.LEVEL3_CATEGORY<>'Transfers & Cost Sharing' THEN -NVL(ss.FYTD_AMOUNT,0) ELSE 0 END) AS REVENUE,
 SUM(CASE WHEN gl.LEVEL2_CATEGORY='Revenue' AND gl.LEVEL3_CATEGORY='Transfers & Cost Sharing' AND gl.LEVEL4_CATEGORY<>'Draft Transfers' THEN -NVL(ss.FYTD_AMOUNT,0) ELSE 0 END) AS TRANSFERS
 FROM WAREUSER.SUMMARY_STATEMENT_DETAIL ss
 JOIN WAREUSER.COST_COLLECTORS_ACCESSIBLE cc ON cc.COST_COLLECTOR_KEY=ss.COST_COLLECTOR_KEY
 JOIN WAREUSER.GL_ACCOUNT_REPORT gl ON gl.GL_ACCOUNT_KEY=ss.GL_ACCOUNT_KEY
 WHERE ss.TIME_MONTH_KEY=:period AND cc.PROFIT_CENTER_NAME=:profit_center_name
 AND cc.IS_CLOSED_COST_COLLECTOR='N' AND gl.REPORT_TYPE_CODE='CEMIT-0'
 AND gl.LEVEL1_CATEGORY<>'Principal' AND gl.IS_SETTLEMENT_ACCOUNT='N'
 AND gl.GL_ACCOUNT_ID NOT IN ('800600','800601','800602','800603','800701')
 GROUP BY cc.COST_COLLECTOR_ID,cc.COST_COLLECTOR_KEY
)
SELECT a.ACCOUNT,a.REVENUE,a.TRANSFERS,a.BUDGET-NVL(c.CARRY,0) AS BUDGET_ALLOCATIONS
FROM amounts a LEFT JOIN carry c ON c.COST_COLLECTOR_KEY=a.COST_COLLECTOR_KEY
"""
    _,rows=core.warehouse_query(sql,fy=period[:4],period=period,profit_center_name='School Of Engineering',query_timeout_ms=90000)
    found={}
    for r in rows:
        key=str(r['ACCOUNT']);assert key not in found
        components={name:str(Decimal(str(r[source] or 0))) for name,source in [('revenue','REVENUE'),('transfers','TRANSFERS'),('budget','BUDGET_ALLOCATIONS')]}
        found[key]={**components,'total':str(sum((Decimal(v) for v in components.values()),Decimal(0)))}
    return found

def attach(result):
    try:
        values=funding(result['period'])
        for row in result['rows']:row['funding']=values.get(row['key'])
        result['funding_as_of']=core.now().isoformat(timespec='seconds')
        result['funding_method']='net-new-funding-v1'
    except Exception:
        result['funding_unavailable']=True
    return result
