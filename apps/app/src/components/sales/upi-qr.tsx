import * as React from 'react';
import QRCode from 'qrcode';

/** UPI payment QR drawn locally in the browser (no third-party QR service sees the payment details). */
export function UpiQr({ link, size = 120 }: { link: string; size?: number }) {
  const [src, setSrc] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    QRCode.toDataURL(link, { margin: 1, width: size * 2, errorCorrectionLevel: 'M' })
      .then((url) => live && setSrc(url))
      .catch(() => live && setSrc(null));
    return () => {
      live = false;
    };
  }, [link, size]);
  if (!src) return null;
  return <img src={src} width={size} height={size} alt="UPI payment QR code" style={{ display: 'block', imageRendering: 'pixelated' }} />;
}
