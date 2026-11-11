/**
 * Parses the GSTR-2B JSON downloaded from the GST portal (docdata.b2b[].inv[].items[]) into
 * reconciliation records. Amounts on the portal are rupees with decimals → integer paise.
 */
export interface Gstr2bRecord {
  supplierGstin: string;
  invoiceNo: string;
  invoiceDate: string;
  invoiceValuePaise: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise: number;
  itcAvailable: boolean;
}

const toPaise = (v: unknown) => Math.round(Number(v ?? 0) * 100);
/** Portal dates are DD-MM-YYYY → YYYY-MM-DD */
const isoDate = (d: unknown) => {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(d ?? ''));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(d ?? '');
};

interface PortalItem { txval?: number; igst?: number; cgst?: number; sgst?: number; cess?: number }
interface PortalInvoice { inum?: string; dt?: string; val?: number; itcavl?: string; items?: PortalItem[] }
interface PortalSupplier { ctin?: string; inv?: PortalInvoice[] }

export function parseGstr2bJson(text: string): Gstr2bRecord[] {
  const json = JSON.parse(text) as { data?: { docdata?: { b2b?: PortalSupplier[] } }; docdata?: { b2b?: PortalSupplier[] } };
  const suppliers = json.data?.docdata?.b2b ?? json.docdata?.b2b;
  if (!Array.isArray(suppliers)) throw new Error('This is not a GSTR-2B JSON file from the GST portal.');
  const out: Gstr2bRecord[] = [];
  for (const s of suppliers) {
    for (const inv of s.inv ?? []) {
      const items = inv.items ?? [];
      const sum = (k: keyof PortalItem) => items.reduce((a, i) => a + toPaise(i[k]), 0);
      out.push({
        supplierGstin: String(s.ctin ?? ''),
        invoiceNo: String(inv.inum ?? ''),
        invoiceDate: isoDate(inv.dt),
        invoiceValuePaise: toPaise(inv.val),
        taxableValuePaise: sum('txval'),
        cgstPaise: sum('cgst'),
        sgstPaise: sum('sgst'),
        igstPaise: sum('igst'),
        cessPaise: sum('cess'),
        itcAvailable: inv.itcavl !== 'N',
      });
    }
  }
  return out;
}
