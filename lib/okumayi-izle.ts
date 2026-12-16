/** Effect temizlendiğinde geç gelen sonuçları yok sayar. Ağ isteğini kesmez. */
export function okumayiIzle<T>(istek: Promise<T>, bitir: (sonuc: T | null) => void) {
  let aktif = true;
  const bildir = (sonuc: T | null) => {
    if (aktif) bitir(sonuc);
  };
  istek.then(bildir, () => bildir(null));
  return () => { aktif = false; };
}
