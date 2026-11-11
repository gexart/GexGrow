import { useEffect, useState } from 'react';
import { api, reportLoadError } from '../../lib/api';

interface Gstr1Row {
  gstin?: string;
  partyName?: string;
  invoiceNo?: string;
  invoiceDate?: string;
  invoiceValuePaise?: number;
  placeOfSupply: string;
  rateBasisPoints: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}
interface Gstr1View {
  returnPeriod: string;
  gstin: string;
  legalName: string;
  b2b: Required<Gstr1Row>[];
  b2cs: Gstr1Row[];
  hsnSummary: { hsnSac: string; description: string; uqc: string; totalQuantityThousandths: number; totalValuePaise: number; taxableValuePaise: number; igstPaise: number; cgstPaise: number; sgstPaise: number; cessPaise: number }[];
  docsIssued: { docType: string; series: string; fromNo: string; toNo: string; totalNumber: number; cancelledNumber: number }[];
  totals: { totalTaxablePaise: number; totalCgstPaise: number; totalSgstPaise: number; totalIgstPaise: number; totalValuePaise: number };
}
const emptyGstr1 = (returnPeriod: string): Gstr1View => ({
  returnPeriod,
  gstin: '',
  legalName: '',
  b2b: [],
  b2cs: [],
  hsnSummary: [],
  docsIssued: [],
  totals: { totalTaxablePaise: 0, totalCgstPaise: 0, totalSgstPaise: 0, totalIgstPaise: 0, totalValuePaise: 0 },
});
import {
  Receipt,
  Download,
  Printer,
} from 'lucide-react';
import { Button, PanelCard } from '@gexpro/ui';
import { formatIndianCurrency, paiseToRupees } from '@gexpro/shared';

const formatPaise = (paise: number) => formatIndianCurrency(paiseToRupees(paise));

export function Gstr1ReportPage() {
  const [activeTab, setActiveTab] = useState<'B2B' | 'B2CS' | 'HSN' | 'DOCS'>('B2B');

  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [gstr1Data, setGstr1Data] = useState<Gstr1View>(emptyGstr1(period));
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    api<Gstr1View>(`/api/reports/gstr1?returnPeriod=${period}`)
      .then((r) => alive && setGstr1Data({ ...emptyGstr1(period), ...r }))
      .catch(() => {
        if (alive) {
          setGstr1Data(emptyGstr1(period));
          reportLoadError();
        }
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [period]);

  // Export CSV in the browser
  const handleExportCsv = () => {
    let csvContent = 'data:text/csv;charset=utf-8,';
    if (activeTab === 'B2B') {
      csvContent += 'GSTIN,Party Name,Invoice No,Date,Invoice Value,Place of Supply,Rate,Taxable Value,CGST,SGST,IGST\n';
      for (const row of gstr1Data.b2b) {
        csvContent += `"${row.gstin}","${row.partyName}","${row.invoiceNo}","${row.invoiceDate}",${row.invoiceValuePaise / 100},"${row.placeOfSupply}",${row.rateBasisPoints / 100}%,${row.taxableValuePaise / 100},${row.cgstPaise / 100},${row.sgstPaise / 100},${row.igstPaise / 100}\n`;
      }
    } else if (activeTab === 'HSN') {
      csvContent += 'HSN/SAC,Description,UQC,Total Qty,Total Value,Taxable Value,CGST,SGST,IGST\n';
      for (const row of gstr1Data.hsnSummary) {
        csvContent += `"${row.hsnSac}","${row.description}","${row.uqc}",${row.totalQuantityThousandths / 1000},${row.totalValuePaise / 100},${row.taxableValuePaise / 100},${row.cgstPaise / 100},${row.sgstPaise / 100},${row.igstPaise / 100}\n`;
      }
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `GSTR1_${activeTab}_${gstr1Data.returnPeriod}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Receipt className="h-6 w-6 text-primary" />
            GSTR-1 Monthly Statement
          </h1>
          <p className="text-sm text-muted-foreground">
            B2B invoices, B2CS consumer supplies, HSN summary, and documents issued tables ready for portal upload.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {loading && <span className="text-xs text-muted-foreground">Loading…</span>}
          <input
            type="month"
            aria-label="Return period"
            value={period}
            onChange={(e) => e.target.value && setPeriod(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="flex items-center gap-1.5"
          >
            <Printer className="h-4 w-4" />
            Print
          </Button>
        </div>
      </div>

      {/* Tax Totals Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-2xl bg-card border border-border">
        <div>
          <span className="text-xs text-muted-foreground">Total Taxable Value</span>
          <div className="text-lg font-bold text-foreground">
            {formatPaise(gstr1Data.totals.totalTaxablePaise)}
          </div>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">CGST + SGST</span>
          <div className="text-lg font-bold text-foreground">
            {formatPaise(gstr1Data.totals.totalCgstPaise + gstr1Data.totals.totalSgstPaise)}
          </div>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">IGST (Inter-State)</span>
          <div className="text-lg font-bold text-foreground">
            {formatPaise(gstr1Data.totals.totalIgstPaise)}
          </div>
        </div>
        <div>
          <span className="text-xs text-primary font-semibold">Total Gross Invoiced</span>
          <div className="text-lg font-black text-primary">
            {formatPaise(gstr1Data.totals.totalValuePaise)}
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <button
          onClick={() => setActiveTab('B2B')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'B2B'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-muted/50 text-muted-foreground hover:bg-muted'
          }`}
        >
          4A, 4B - B2B Invoices ({gstr1Data.b2b.length})
        </button>
        <button
          onClick={() => setActiveTab('B2CS')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'B2CS'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-muted/50 text-muted-foreground hover:bg-muted'
          }`}
        >
          7 - B2C Small ({gstr1Data.b2cs.length})
        </button>
        <button
          onClick={() => setActiveTab('HSN')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'HSN'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-muted/50 text-muted-foreground hover:bg-muted'
          }`}
        >
          12 - HSN Summary ({gstr1Data.hsnSummary.length})
        </button>
        <button
          onClick={() => setActiveTab('DOCS')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'DOCS'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-muted/50 text-muted-foreground hover:bg-muted'
          }`}
        >
          13 - Docs Issued
        </button>
      </div>

      {/* B2B Table */}
      {activeTab === 'B2B' && (
        <PanelCard title="Table 4: Taxable outward supplies made to registered persons (B2B)">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-xs font-semibold text-muted-foreground uppercase">
                  <th className="py-3 px-4">GSTIN of Recipient</th>
                  <th className="py-3 px-4">Party Name</th>
                  <th className="py-3 px-4">Invoice No</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">POS</th>
                  <th className="py-3 px-4 text-right">Taxable Value</th>
                  <th className="py-3 px-4 text-right">CGST</th>
                  <th className="py-3 px-4 text-right">SGST</th>
                  <th className="py-3 px-4 text-right">IGST</th>
                  <th className="py-3 px-4 text-right">Invoice Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {gstr1Data.b2b.map((row, idx) => (
                  <tr key={idx} className="hover:bg-muted/20 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-foreground">{row.gstin}</td>
                    <td className="py-3 px-4 font-medium text-foreground">{row.partyName}</td>
                    <td className="py-3 px-4 font-mono text-muted-foreground">{row.invoiceNo}</td>
                    <td className="py-3 px-4 text-muted-foreground">{row.invoiceDate}</td>
                    <td className="py-3 px-4 text-muted-foreground">{row.placeOfSupply}</td>
                    <td className="py-3 px-4 text-right font-semibold text-foreground">
                      {formatPaise(row.taxableValuePaise)}
                    </td>
                    <td className="py-3 px-4 text-right text-muted-foreground">
                      {formatPaise(row.cgstPaise)}
                    </td>
                    <td className="py-3 px-4 text-right text-muted-foreground">
                      {formatPaise(row.sgstPaise)}
                    </td>
                    <td className="py-3 px-4 text-right text-muted-foreground">
                      {formatPaise(row.igstPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-primary">
                      {formatPaise(row.invoiceValuePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      )}

      {/* HSN Summary Table */}
      {activeTab === 'HSN' && (
        <PanelCard title="Table 12: HSN-wise summary of outward supplies">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-xs font-semibold text-muted-foreground uppercase">
                  <th className="py-3 px-4">HSN / SAC</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">UQC</th>
                  <th className="py-3 px-4 text-right">Total Qty</th>
                  <th className="py-3 px-4 text-right">Taxable Value</th>
                  <th className="py-3 px-4 text-right">CGST</th>
                  <th className="py-3 px-4 text-right">SGST</th>
                  <th className="py-3 px-4 text-right">IGST</th>
                  <th className="py-3 px-4 text-right">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {gstr1Data.hsnSummary.map((row, idx) => (
                  <tr key={idx} className="hover:bg-muted/20 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-foreground">{row.hsnSac}</td>
                    <td className="py-3 px-4 text-muted-foreground">{row.description}</td>
                    <td className="py-3 px-4 font-mono text-muted-foreground">{row.uqc}</td>
                    <td className="py-3 px-4 text-right font-medium text-foreground">
                      {row.totalQuantityThousandths / 1000}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-foreground">
                      {formatPaise(row.taxableValuePaise)}
                    </td>
                    <td className="py-3 px-4 text-right text-muted-foreground">
                      {formatPaise(row.cgstPaise)}
                    </td>
                    <td className="py-3 px-4 text-right text-muted-foreground">
                      {formatPaise(row.sgstPaise)}
                    </td>
                    <td className="py-3 px-4 text-right text-muted-foreground">
                      {formatPaise(row.igstPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-primary">
                      {formatPaise(row.totalValuePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      )}

      {/* Docs Issued */}
      {activeTab === 'DOCS' && (
        <PanelCard title="Table 13: Documents issued during the tax period">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-xs font-semibold text-muted-foreground uppercase">
                  <th className="py-3 px-4">Document Type</th>
                  <th className="py-3 px-4">Prefix / Series</th>
                  <th className="py-3 px-4">From No.</th>
                  <th className="py-3 px-4">To No.</th>
                  <th className="py-3 px-4 text-right">Total Issued</th>
                  <th className="py-3 px-4 text-right">Cancelled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {gstr1Data.docsIssued.map((doc, idx) => (
                  <tr key={idx} className="hover:bg-muted/20 transition-colors">
                    <td className="py-3 px-4 font-semibold text-foreground">{doc.docType}</td>
                    <td className="py-3 px-4 font-mono text-muted-foreground">{doc.series}</td>
                    <td className="py-3 px-4 font-mono text-foreground">{doc.fromNo}</td>
                    <td className="py-3 px-4 font-mono text-foreground">{doc.toNo}</td>
                    <td className="py-3 px-4 text-right font-bold text-foreground">{doc.totalNumber}</td>
                    <td className="py-3 px-4 text-right text-muted-foreground">{doc.cancelledNumber}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      )}
    </div>
  );
}
