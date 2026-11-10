import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, StatusPill } from '@gexpro/ui';
import {
  ITEM_IMPORT_FIELDS,
  autoDetectColumnMapping,
  parseItemImportRow,
} from '@gexpro/shared';
import {
  Upload,
  Download,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Check,
} from 'lucide-react';

export function ItemsImportPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'UPLOAD' | 'MAP' | 'PREVIEW' | 'DONE'>('UPLOAD');
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, any>[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{ count: number } | null>(null);

  // Download sample CSV template
  const handleDownloadTemplate = () => {
    const headers = [
      'Item Name',
      'Sale Price',
      'Purchase Price',
      'GST %',
      'HSN Code',
      'SKU',
      'Barcode',
      'Unit',
      'Opening Stock',
      'Category',
    ];
    const sampleRow = [
      'Basmati Rice 1kg',
      '150.00',
      '120.00',
      '5',
      '1006',
      'SKU-RICE-01',
      '8901234567890',
      'PCS',
      '50',
      'Grains',
    ];
    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), sampleRow.join(',')].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'gexpro_items_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Simple CSV parser in browser
  const parseCsvText = (text: string) => {
    const lines = text
      .split(/\r\n|\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) {
      throw new Error('CSV must contain a header row and at least one data row');
    }

    const headers = lines[0]!.split(',').map((h) => h.trim().replace(/^["']|["']$/g, ''));
    const rows: Record<string, any>[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]!;
      // Split by comma outside quotes
      const values = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map((v) =>
        v.trim().replace(/^["']|["']$/g, ''),
      );

      const rowObj: Record<string, any> = {};
      headers.forEach((h, idx) => {
        rowObj[h] = values[idx] || '';
      });
      rows.push(rowObj);
    }

    return { headers, rows };
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setFileName(selected.name);
    setError(null);
    setLoading(true);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = String(event.target?.result || '');
        const { headers, rows } = parseCsvText(text);

        setCsvHeaders(headers);
        setRawRows(rows);

        // Auto-detect column mapping
        const detected = autoDetectColumnMapping(headers, ITEM_IMPORT_FIELDS);
        setColumnMapping(detected);

        setStep('MAP');
      } catch (err: any) {
        setError(err.message || 'Failed to parse file');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsText(selected);
  };

  const handleProceedToPreview = () => {
    // Check that required fields (Item Name & Sale Price) are mapped
    if (!columnMapping['name']) {
      setError("Please map the 'Item Name' column");
      return;
    }
    if (!columnMapping['salePrice']) {
      setError("Please map the 'Sale Price' column");
      return;
    }

    setError(null);
    const results = rawRows.map((r, i) => parseItemImportRow(r, columnMapping, i + 1));
    setParsedRows(results);
    setStep('PREVIEW');
  };

  const handleConfirmImport = async () => {
    const validItems = parsedRows.filter((r) => r.isValid).map((r) => r.data);
    if (validItems.length === 0) {
      setError('No valid items found to import');
      return;
    }

    setLoading(true);
    setError(null);

    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || 'biz_default';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const itemsPayload = validItems.map((item) => ({
      name: item.name,
      type: 'GOODS',
      salePricePaise: item.salePricePaise,
      purchasePricePaise: item.purchasePricePaise,
      taxRateId: `tax_${item.taxRateBasisPoints}`,
      hsnSac: item.hsnSac,
      sku: item.sku || undefined,
      barcode: item.barcode || undefined,
      unitId: `unit_${item.unit.toLowerCase()}`,
      openingStockThousandths: item.openingStockThousandths,
    }));

    try {
      const res = await fetch('/api/masters/items/bulk', {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: itemsPayload }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to import items');
      }

      setImportSummary({ count: data.insertedCount || validItems.length });
      setStep('DONE');
    } catch (err: any) {
      setError(err.message || 'Error during batch import');
    } finally {
      setLoading(false);
    }
  };

  const validRowCount = parsedRows.filter((r) => r.isValid).length;
  const invalidRowCount = parsedRows.filter((r) => !r.isValid).length;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex items-center space-x-3">
        <button
          onClick={() => navigate('/items')}
          className="p-2 rounded-xl border border-border bg-card hover:bg-muted text-muted-foreground transition"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Excel / CSV Item Import
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Bulk upload products, barcodes, and inventory from Excel, Vyapar, Swipe, or Tally.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* STEP 1: UPLOAD */}
      {step === 'UPLOAD' && (
        <div className="bg-card rounded-2xl border border-border p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
            <div>
              <h2 className="text-base font-bold text-foreground">Step 1: Upload your file</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                We accept CSV and Excel files with standard headers or exported from Swipe / Vyapar.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={handleDownloadTemplate}
              className="h-9 text-xs font-semibold shrink-0"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Download Sample Template
            </Button>
          </div>

          <div className="border-2 border-dashed border-border rounded-2xl p-10 flex flex-col items-center justify-center text-center hover:border-primary/50 transition">
            <FileSpreadsheet className="h-12 w-12 text-primary/60 mb-3" />
            <div className="text-sm font-bold text-foreground">Drop your CSV file here, or browse</div>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              Supports .csv files with up to 1,000 items. Fast sub-10s serverless processing.
            </p>

            <label className="mt-5">
              <span className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-white hover:bg-primary/90 cursor-pointer shadow-xs transition">
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                Select File
              </span>
              <input
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>
      )}

      {/* STEP 2: COLUMN MAPPING */}
      {step === 'MAP' && (
        <div className="bg-card rounded-2xl border border-border p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div>
              <h2 className="text-base font-bold text-foreground">Step 2: Map Columns</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Match your spreadsheet columns with GexGrow fields. We auto-detected matches below.
              </p>
            </div>
            <div className="flex items-center space-x-2">
              {fileName && (
                <span className="text-xs font-mono text-muted-foreground px-2 py-0.5 rounded-md bg-muted">
                  {fileName}
                </span>
              )}
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-muted text-muted-foreground">
                {rawRows.length} rows loaded
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ITEM_IMPORT_FIELDS.map((field) => (
              <div key={field.internalKey} className="p-3.5 rounded-xl border border-border bg-canvas space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground">
                    {field.label} {field.required && <span className="text-rose-500">*</span>}
                  </label>
                  {columnMapping[field.internalKey] && (
                    <span className="text-[10px] text-emerald-600 font-bold flex items-center">
                      <Check className="h-3 w-3 mr-0.5" /> Matched
                    </span>
                  )}
                </div>

                <select
                  value={columnMapping[field.internalKey] || ''}
                  onChange={(e) =>
                    setColumnMapping({
                      ...columnMapping,
                      [field.internalKey]: e.target.value,
                    })
                  }
                  className="w-full h-9 px-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">-- Do Not Import --</option>
                  {csvHeaders.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-border">
            <Button variant="outline" onClick={() => setStep('UPLOAD')}>
              Back
            </Button>
            <Button variant="primary" onClick={handleProceedToPreview}>
              Preview Parsed Items &rarr;
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: PREVIEW */}
      {step === 'PREVIEW' && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs space-y-4">
          <div className="p-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-foreground">Step 3: Review & Confirm</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Inspect items before adding them to your master catalog.
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-xs px-3 py-1 rounded-full font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                {validRowCount} Ready
              </span>
              {invalidRowCount > 0 && (
                <span className="text-xs px-3 py-1 rounded-full font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                  {invalidRowCount} Errors
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto max-h-96 px-6">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-muted-foreground bg-canvas sticky top-0">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Item Name</th>
                  <th className="py-2.5 px-3">Sale Price</th>
                  <th className="py-2.5 px-3">Tax %</th>
                  <th className="py-2.5 px-3">SKU / Barcode</th>
                  <th className="py-2.5 px-3">Stock</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {parsedRows.slice(0, 50).map((row) => (
                  <tr key={row.rowNumber} className={row.isValid ? '' : 'bg-rose-50/30'}>
                    <td className="py-2.5 px-3 text-muted-foreground font-mono">{row.rowNumber}</td>
                    <td className="py-2.5 px-3 font-semibold text-foreground">{row.data.name || '-'}</td>
                    <td className="py-2.5 px-3 font-semibold">
                      ₹{(row.data.salePricePaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3">{row.data.taxRateBasisPoints / 100}%</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-muted-foreground">
                      {row.data.barcode || row.data.sku || '-'}
                    </td>
                    <td className="py-2.5 px-3">{row.data.openingStockThousandths / 1000}</td>
                    <td className="py-2.5 px-3">
                      {row.isValid ? (
                        <StatusPill label="Valid" variant="success" />
                      ) : (
                        <span className="text-[10px] text-rose-600 font-bold">
                          {row.errors.join(', ')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-6 border-t border-border flex items-center justify-between">
            <Button variant="outline" onClick={() => setStep('MAP')} disabled={loading}>
              Back
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmImport}
              disabled={loading || validRowCount === 0}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {loading ? 'Importing Items...' : `Confirm & Import ${validRowCount} Items`}
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4: DONE */}
      {step === 'DONE' && (
        <div className="bg-card rounded-2xl border border-border p-10 text-center shadow-xs space-y-4">
          <div className="h-14 w-14 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Items Imported Successfully!
          </h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {importSummary?.count} items have been added to your catalog with prices, barcodes, and opening stock.
          </p>
          <div className="pt-4">
            <Button variant="primary" onClick={() => navigate('/items')}>
              View Items Masters
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
