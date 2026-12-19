import { consentVersion, myTime, type EventFile } from './contracts.ts'
// Change consentVersion when revising either translation. D1 Time Travel
// retains up to 30 days on Paid. Use the longer bound for either plan.
export function notice(event: EventFile, contact: string) {
  const close = myTime(event.closesAt),
    purge = myTime(event.purgeAt)
  // The event expires immediately, but deletion runs at the next daily cron.
  const sweep = new Date(event.purgeAt)
  sweep.setUTCHours(19, 0, 0, 0)
  if (sweep.getTime() < Date.parse(event.purgeAt)) sweep.setUTCDate(sweep.getUTCDate() + 1)
  const scheduled = myTime(sweep.getTime())
  const final = myTime(sweep.getTime() + 30 * 86400000)
  return {
    version: consentVersion,
    en: [
      'One person runs this unofficial project. It offers no medical advice. A report cannot show where anyone was infected.',
      'We ask only for the concert night, section and positive test category. No seat number, name, contact details or test date. We also keep a receipt digest, consent version, consent time and revision to manage your report.',
      'We hide counts below five. This cannot guarantee anonymity. Participation varies and one person can submit multiple reports.',
      'Save your receipt to check, replace or withdraw your report. We cannot recover it. Withdrawal removes your report from the active database. Already shared copies may remain.',
      'Intake closes ' +
        close +
        '. Reports expire at ' +
        purge +
        '. Deletion is scheduled for ' +
        scheduled +
        '. Allow until ' +
        final +
        ' for backup expiry if the purge succeeds on schedule.',
      'Questions or removal without a receipt? Contact ' +
        contact +
        '. The owner cannot locate a single report without its receipt.',
    ],
    ms: [
      'Projek tidak rasmi ini dikendalikan oleh seorang individu. Tiada nasihat perubatan diberikan. Laporan tidak dapat menunjukkan tempat jangkitan.',
      'Kami hanya meminta malam konsert, seksyen dan kategori ujian positif. Nombor tempat duduk, nama, maklumat hubungan dan tarikh ujian tidak diminta. Kami juga menyimpan hash resit, versi dan masa persetujuan serta versi laporan untuk mengurus laporan anda.',
      'Bilangan di bawah lima dirahsiakan. Identiti anda masih mungkin dikenal pasti. Penyertaan berbeza dan seorang individu boleh menghantar beberapa laporan.',
      'Simpan resit untuk menyemak, mengganti atau menarik balik laporan. Resit tidak boleh dipulihkan. Laporan ditarik balik dipadam daripada pangkalan data aktif. Salinan yang sudah dikongsi mungkin kekal.',
      'Pelaporan ditutup pada ' +
        close +
        '. Tempoh laporan tamat pada ' +
        purge +
        '. Pemadaman dijadualkan pada ' +
        scheduled +
        '. Jika berjalan mengikut jadual, tempoh simpanan salinan sandaran tamat selewat-lewatnya pada ' +
        final +
        '.',
      'Pertanyaan atau permintaan pemadaman tanpa resit? Hubungi ' +
        contact +
        '. Pemilik tidak dapat mengenal pasti satu laporan tanpa resitnya.',
    ],
  }
}
