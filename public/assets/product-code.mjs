export function validGtin(value) {
  if (!/^\d+$/.test(value) || ![8, 12, 13, 14].includes(value.length)) return false;
  const digits = [...value].reverse().map(Number);
  return digits.reduce((sum, digit, index) => sum + digit * (index % 2 ? 3 : 1), 0) % 10 === 0;
}

export function productCode(result) {
  const text = (result.text || '').trim();
  let digits;
  if (/^(?:EAN8|EAN13|ISBN|UPCA|UPCE|ITF|ITF14|DataBar(?:Omni|Stk|StkOmni|Ltd)?)$/.test(result.format)) {
    if (result.format.startsWith('ITF') && text.length !== 14) return null;
    // ZXing can report UPC-E with its already-expanded UPC-A digits.
    if (result.format === 'UPCE' && /^(?:0?\d{12})$/.test(text)) {
      digits = text;
    } else if (result.format === 'UPCE') {
      if (!/^[01]\d{7}$/.test(text)) return null;
      const [prefix, first, second, third, fourth, fifth, mode, check] = text;
      const manufacturer = /[012]/.test(mode) ? first + second + mode + '00'
        : mode === '3' ? first + second + third + '00'
        : mode === '4' ? first + second + third + fourth + '0'
        : first + second + third + fourth + fifth;
      const item = /[012]/.test(mode) ? '00' + third + fourth + fifth
        : mode === '3' ? '000' + fourth + fifth
        : mode === '4' ? '0000' + fifth : '0000' + mode;
      digits = prefix + manufacturer + item + check;
    } else {
      digits = text;
    }
  } else {
    // Read only the product identifier. Lot numbers and serials stay local.
    const element = /^\(01\)(\d{14})(?!\d)/.exec(text)?.[1];
    const gs1 = result.contentType === 'GS1' && /^01(\d{14})/.exec(text)?.[1];
    digits = element || gs1;
    if (!digits && (result.symbology === 'QRCode' || /^(?:QRCode|DataMatrix)$/.test(result.format))) {
      try {
        const url = new URL(text);
        if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) {
          digits = /\/01\/(\d{14})(?:\/|$)/.exec(url.pathname)?.[1];
        }
      } catch {
        return null;
      }
    }
  }
  if (!digits || !validGtin(digits)) return null;
  const unpadded = digits.replace(/^0+/, '');
  if (digits.length === 14 && digits.startsWith('000000') && validGtin(digits.slice(-8))) return digits.slice(-8);
  if (digits.length >= 13 && unpadded.length <= 12 && validGtin(digits.slice(-12))) return digits.slice(-12);
  if (digits.length === 14 && digits.startsWith('0') && validGtin(digits.slice(-13))) return digits.slice(-13);
  return digits;
}
