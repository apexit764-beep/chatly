import { useRef } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { cn } from '@/utils/cn';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 800;

/**
 * Reads a JPG/PNG and shrinks it to at most 800px, so the demo can keep it in the browser.
 * The real upload goes to `/media` and stores the returned URL instead.
 */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    image.src = url;
  });
}

interface Props {
  value?: string;
  onChange: (src: string | undefined) => void;
  /** Small square for an item; wide for a message picture. */
  variant?: 'item' | 'message';
}

export function ImagePicker({ value, onChange, variant = 'message' }: Props): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const showToast = useUIStore((s) => s.showToast);
  const fail = (): void => showToast('تعذّر رفع الصورة. استخدم JPG أو PNG حتى 5 ميجابايت', 'error');

  const pick = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    if (!/^image\/(jpeg|png)$/.test(file.type) || file.size > MAX_BYTES) { fail(); return; }
    try { onChange(await shrink(file)); } catch { fail(); }
  };

  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="image/jpeg,image/png"
      className="hidden"
      onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }}
    />
  );

  if (variant === 'item') {
    return (
      <div className="flex flex-col items-center gap-1">
        {fileInput}
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={cn(
            'flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg border',
            value ? 'border-border-light dark:border-border-dark' : 'border-dashed border-gray-400 bg-bg-light text-muted-light dark:bg-bg-dark dark:text-muted-dark',
          )}
          title={value ? 'تغيير' : 'رفع صورة'}
        >
          {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-5 w-5" />}
        </button>
        <span className="text-[11px]">
          {value ? (
            <button type="button" onClick={() => onChange(undefined)} className="text-danger">إزالة الصورة</button>
          ) : (
            <button type="button" onClick={() => input.current?.click()} className="text-primary">رفع صورة</button>
          )}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-2">
      {fileInput}
      {value ? (
        <div className="flex items-center gap-3">
          <img src={value} alt="" className="h-16 w-24 rounded-lg border border-border-light object-cover dark:border-border-dark" />
          <button type="button" onClick={() => input.current?.click()} className="text-small font-semibold text-primary">تغيير</button>
          <button type="button" onClick={() => onChange(undefined)} className="inline-flex items-center gap-1 text-small text-danger">
            <Trash2 className="h-3.5 w-3.5" /> إزالة الصورة
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-gray-400 px-3 py-1 text-[12px] text-muted-light hover:text-current dark:text-muted-dark"
        >
          <ImagePlus className="h-3.5 w-3.5" /> إضافة صورة (اختياري)
        </button>
      )}
    </div>
  );
}
