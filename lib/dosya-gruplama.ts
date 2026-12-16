/** Aynı dosyadaki satırların geliş sırasını ve tekrarlarını korur. */
export function dosyayaGoreGrupla<T extends { dosya_id: string }>(satirlar: readonly T[] | null) {
  const gruplar = new Map<string, T[]>();
  for (const satir of satirlar ?? []) {
    const grup = gruplar.get(satir.dosya_id);
    if (grup) grup.push(satir);
    else gruplar.set(satir.dosya_id, [satir]);
  }
  return gruplar;
}
