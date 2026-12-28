import { useState } from 'react';
import { Check, FileText, FileUp, RefreshCw, X } from 'lucide-react';
import { Button, Modal } from '@components/ui';
import { DOC_LABEL, countryOf, useNumbersStore, type DocKey } from '@/store/useNumbersStore';
import { useUIStore } from '@/store/useUIStore';
import { cn } from '@/utils/cn';

const MAX_MB = 10;
const ALLOWED = /\.(pdf|jpe?g|png)$/i;
const DOC_HINT: Record<DocKey, string> = {
  cr: 'نسخة سارية وواضحة باسم شركتك',
  address: 'مثل فاتورة خدمات أو عقد إيجار',
  id: 'جواز سفر أو بطاقة هوية سارية',
};

interface Picked {
  name: string;
  size: number;
}

const sizeText = (bytes: number): string => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** One document: choose or drop a file, then replace or remove it. Its problem shows on it, not in a toast. */
function DocRow({ doc, file, onPick }: { doc: DocKey; file?: Picked; onPick: (f?: Picked) => void }): JSX.Element {
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const take = (f?: File): void => {
    if (!f) return;
    // Dropped files skip the picker's own type filter.
    const problem = !ALLOWED.test(f.name) ? 'نوع الملف غير مدعوم. اختر PDF أو JPG أو PNG.' : f.size > MAX_MB * 1024 * 1024 ? `حجم الملف ${sizeText(f.size)}، والحد الأقصى ${MAX_MB} MB.` : f.size === 0 ? 'الملف فارغ. اختر ملفًا آخر.' : '';
    setError(problem);
    if (!problem) onPick({ name: f.name, size: f.size });
  };
  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
        className={cn(
          'flex items-center gap-1 rounded-xl border transition-colors focus-within:ring-2 focus-within:ring-primary/30',
          over ? 'border-primary bg-primary/5' : error ? 'border-danger/60' : file ? 'border-success/50 bg-success/5' : 'border-dashed border-slate-300 dark:border-slate-600 hover:border-primary/60',
        )}
      >
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 p-3">
          <span className={cn('h-10 w-10 flex-shrink-0 rounded-lg inline-flex items-center justify-center', file ? 'bg-success/15 text-success' : 'bg-primary/10 text-primary dark:text-blue-300')}>
            {file ? <FileText className="h-5 w-5" /> : <FileUp className="h-5 w-5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-body font-semibold">{DOC_LABEL[doc]} {file && <Check className="h-4 w-4 text-success" />}</span>
            {file ? (
              <span className="flex items-center gap-1.5 text-[12px] text-muted-light dark:text-muted-dark">
                <bdi className="truncate">{file.name}</bdi> <span dir="ltr" className="flex-shrink-0">{sizeText(file.size)}</span>
              </span>
            ) : (
              <span className="block text-[12px] text-muted-light dark:text-muted-dark">{DOC_HINT[doc]}</span>
            )}
          </span>
          <span className="flex-shrink-0 text-small font-semibold text-primary dark:text-blue-300 inline-flex items-center gap-1">
            {file ? <><RefreshCw className="h-3.5 w-3.5" /> <span className="sr-only sm:not-sr-only">تغيير</span></> : 'اختر ملفًا'}
          </span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            aria-label={DOC_LABEL[doc]}
            className="sr-only"
            onChange={(e) => {
              take(e.target.files?.[0]);
              // So that choosing the same file again counts as a change.
              e.target.value = '';
            }}
          />
        </label>
        {file && (
          <button type="button" aria-label={`إزالة ${DOC_LABEL[doc]}`} title="إزالة" onClick={() => { setError(''); onPick(undefined); }} className="me-2 h-8 w-8 flex-shrink-0 rounded-full inline-flex items-center justify-center text-muted-light dark:text-muted-dark hover:text-danger hover:bg-danger/10">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-danger">{error}{file ? ' بقي الملف السابق.' : ''}</p>}
    </div>
  );
}

/** Upload a country's documents. Closing keeps the chosen files, so «لاحقًا» doesn't mean starting over. */
export function DocsModal({ country, onClose }: { country: string | null; onClose: () => void }): JSX.Element {
  const submitDocs = useNumbersStore((s) => s.submitDocs);
  const showToast = useUIStore((s) => s.showToast);
  const [files, setFiles] = useState<Partial<Record<DocKey, Picked>>>({});
  const c = country ? countryOf(country) : undefined;
  const added = c ? c.docs.filter((d) => files[d]).length : 0;
  const complete = !!c && added === c.docs.length;
  const send = (): void => {
    if (!country || !c || !complete) return;
    submitDocs(country, Object.fromEntries(c.docs.map((d) => [d, files[d]?.name])));
    showToast('تم إرسال المستندات للمراجعة', 'success');
    setFiles({});
    onClose();
  };
  return (
    <Modal
      open={!!c}
      onClose={onClose}
      title={`مستندات ${c?.nameAr ?? ''}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>لاحقًا</Button>
          <Button className="text-white" disabled={!complete} onClick={send}>إرسال للمراجعة</Button>
        </>
      }
    >
      {c && (
        <div className="space-y-4">
          <p className="text-small text-muted-light dark:text-muted-dark">الجهة المنظِّمة في {c.nameAr} تطلب مستندات شركتك قبل تفعيل الرقم. ترفعها مرة واحدة، وتُستخدم لكل أرقامك في الدولة نفسها.</p>
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] font-semibold">
            {['ارفع المستندات', 'نراجعها', 'ادفع الشهر الأول', 'يتفعّل الرقم'].map((t, i) => (
              <li key={t} className={cn('inline-flex items-center gap-1.5', i ? 'text-muted-light dark:text-muted-dark' : 'text-primary dark:text-blue-300')}>
                {i > 0 && <span aria-hidden className="h-px w-4 bg-slate-300 dark:bg-slate-600" />}
                <span className={cn('h-5 w-5 rounded-full inline-flex items-center justify-center text-[11px] tabular-nums', i ? 'bg-border-light dark:bg-border-dark' : 'bg-primary text-white')}>{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
          <div className="space-y-2.5">
            {c.docs.map((d) => <DocRow key={d} doc={d} file={files[d]} onPick={(f) => setFiles((x) => ({ ...x, [d]: f }))} />)}
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap text-[12px] text-muted-light dark:text-muted-dark">
            <span>PDF أو JPG أو PNG، حتى {MAX_MB} MB لكل ملف.</span>
            <span className={cn('font-semibold', complete && 'text-success')}>{complete ? 'كل المستندات جاهزة للإرسال' : `أُضيف ${added} من ${c.docs.length}`}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}
