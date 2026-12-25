import { createContext, useContext, useMemo, type ReactNode } from "react";

export type Lang = "ms" | "en";

/**
 * English copy. Keys are the Malay source strings used by the redesigned UI.
 * Anything not listed here falls back to the Malay key.
 */
const EN: Record<string, string> = {
  "{count} dana": "{count} funds",
  "{count} profil": "{count} profiles",
  "{count} lejar": "{count} ledgers",
  "{years} tahun": "{years} years",
  "01 Dis 2026": "01 Dec 2026",
  "Ahli keluarga": "Family member",
  "Ahli keluarga & akses": "Family members & access",
  "Ahli keluarga tidak boleh mengubah data.": "Family members cannot change data.",
  "AI akan mengisi jumlah, tarikh dan jenis transaksi.": "AI will fill in the amount, date and transaction type.",
  "AI memproses...": "AI processing...",
  "AI sedia": "AI ready",
  "Akaun": "Account",
  "Akaun {name} dikemas kini.": "Account {name} updated.",
  "Akaun baharu akan diminta menetapkan kata laluan.": "New accounts will be prompted to set a password.",
  "Akaun baharu": "New account",
  "Akaun baharu dikesan": "New account detected",
  "Akaun ini belum mempunyai kata laluan. Tetapkan kata laluan baharu untuk meneruskan.": "This account has no password yet. Set a new password to continue.",
  "Akaun ini sudah aktif. Sila masukkan kata laluan anda.": "This account is already active. Please enter your password.",
  "Akaun keluarga tidak dapat dimuatkan. Cuba lagi.": "Could not load family accounts. Try again.",
  "Akaun keluarga tidak dijumpai.": "Family account not found.",
  "Akaun sedia ada": "Existing account",
  "Akaun sedia ada akan diminta kata laluan.": "Existing accounts will be prompted for their password.",
  "Akaun utama": "Main account",
  "Akaun utama · {count} lejar": "Main account · {count} ledgers",
  "Akaun utama · Aktif": "Main account · Active",
  "Akaun utama · Belum log masuk": "Main account · Not logged in",
  "Akaun utama {name} ditambah.": "Main account {name} added.",
  "Akaun utama akan log masuk dengan emel ini.": "The main account will log in with this email.",
  "Akaun utama anda tidak boleh disunting di sini.": "Your main account can't be edited here.",
  "Akaun utama baharu": "New main account",
  "Akaun utama menggunakan emel ini untuk log masuk.": "The main account uses this email to log in.",
  "Akaun, bahasa dan paparan": "Account, language and display",
  "Akses lihat sahaja": "View-only access",
  "Akses lihat sahaja akan diberikan kepada {email}. Pilih profil yang hendak dikongsi.": "View-only access will be granted to {email}. Choose the profiles to share.",
  "Akses lihat sahaja dibatalkan.": "View-only access revoked.",
  "Akses lihat sahaja diberikan kepada {email}.": "View-only access granted to {email}.",
  "Akses lihat sahaja hanya untuk melihat.": "View-only access is for viewing only.",
  "Akses lihat sahaja untuk {name} telah dibatalkan.": "View-only access for {name} has been revoked.",
  "Akses perkongsian sedia ada dikekalkan.": "Existing shared access is retained.",
  "Aktif": "Active",
  "Aktifkan akaun": "Activate account",
  "al-Mustaghallat (Dividen)": "al-Mustaghallat (Dividend)",
  "Anda log masuk menggunakan kata laluan sementara. Tetapkan kata laluan baharu untuk meneruskan.": "You are logged in with a temporary password. Set a new password to continue.",
  "Andaian": "Assumptions",
  "Ang. Dividen": "Est. Dividend",
  "Anggaran dividen": "Estimated dividend",
  "Anggaran nilai akhir": "Estimated final value",
  "Anggaran pulangan dividen tahunan.": "Estimated annual dividend return.",
  "Anggaran tahunan Kelas A": "Class A annual estimate",
  "Anggaran zakat tahunan": "Estimated annual zakat",
  "ASBF (Hasil)": "ASBF (Returns)",
  "Bahasa": "Language",
  "Bahasa Inggeris": "English language",
  "Bahasa, tema & akaun": "Language, theme & account",
  "Bahasa utama": "Main language",
  "Baki Awal": "Opening Balance",
  "Baki awal dan transaksi boleh ditambah selepas ini.": "Opening balance and transactions can be added later.",
  "Baki minimum bulanan": "Minimum monthly balance",
  "Baki minimum bulanan mengikut bulan": "Minimum monthly balance by month",
  "Batal": "Cancel",
  "Batal akses": "Revoke access",
  "Batal akses lihat sahaja": "Revoke view-only access",
  "Batal akses lihat sahaja untuk {name} ({email}) pada profil {profile}?": "Revoke view-only access for {name} ({email}) on profile {profile}?",
  "Bawah Nisab": "Below Nisab",
  "Bayaran Zakat": "Zakat Payment",
  "Belum ada akaun?": "Don't have an account?",
  "Belum ada akses lihat sahaja dikongsi.": "No view-only access shared yet.",
  "Belum ada lejar dana ditambah.": "No fund ledgers added yet.",
  "Belum ada pegangan untuk dikira.": "No holdings to calculate yet.",
  "Belum ada sijil ASBF.": "No ASBF certificates yet.",
  "Belum ada transaksi direkodkan.": "No transactions recorded yet.",
  "Belum Cukup Haul": "Haul Not Complete",
  "Boleh log masuk dengan emel": "Can log in with email",
  "Butiran diisi daripada resit. Sila semak sebelum simpan.": "Details filled from the receipt. Please review before saving.",
  "Butiran lejar": "Ledger details",
  "Butiran profil": "Profile details",
  "Caruman": "Contribution",
  "CARUMAN": "CONTRIBUTION",
  "Caruman bulanan": "Monthly contribution",
  "Caruman bulanan (RM)": "Monthly contribution (RM)",
  "Caruman bulanan tidak boleh melebihi RM1,000,000.": "Monthly contribution cannot exceed RM1,000,000.",
  "Cipta Akaun Pentadbir": "Create Admin Account",
  "Cipta akaun pentadbir pertama. Pendaftaran awam dikunci selepas langkah ini.": "Create the first admin account. Public registration is locked after this step.",
  "Cth. Ahmad": "e.g. Ahmad",
  "Cth. Caruman bulanan": "e.g. Monthly contribution",
  "Cth. TRX-ASB-202612": "e.g. TRX-ASB-202612",
  "Cukup Nisab": "Meets Nisab",
  "Daftar akaun utama atau sub-profil keluarga": "Register a main account or family sub-profile",
  "Data pada Ringkasan, Lejar, Unjuran dan Zakat akan mengikut profil ini.": "Data across Overview, Ledger, Projection and Zakat will follow this profile.",
  "Dikongsi": "Shared",
  "Daftarkan lejar dana harga tetap untuk profil.": "Register a fixed-price fund ledger for a profile.",
  "Dana": "Fund",
  "Dana harga tetap": "Fixed-price funds",
  "Digunakan untuk mod Konsisten dalam unjuran.": "Used for Consistent mode in the projection.",
  "Dikecualikan": "Exempt",
  "Dividen": "Dividend",
  "Dividen Dilabur Semula": "Reinvested Dividend",
  "Dividen terkumpul": "Accumulated dividends",
  "Edit Ahli Keluarga": "Edit Family Member",
  "Edit Lejar": "Edit Ledger",
  "Edit Rekod": "Edit Record",
  "Emel": "Email",
  "Emel ahli keluarga": "Family member email",
  "Emel diperlukan.": "Email is required.",
  "Emel ini belum didaftarkan. Minta pentadbir keluarga menambah akaun anda.": "This email is not registered yet. Ask a family admin to add your account.",
  "Emel ini didaftarkan oleh pentadbir keluarga. Tetapkan kata laluan untuk aktifkan akaun.": "This email was registered by a family admin. Set a password to activate the account.",
  "Emel pentadbir": "Admin email",
  "Emel tidak sah.": "Invalid email.",
  "Gagal berkongsi akses.": "Failed to share access.",
  "Gagal log keluar. Sila cuba lagi.": "Failed to log out. Please try again.",
  "Gagal membatalkan akses.": "Failed to revoke access.",
  "Gagal memuat naik resit.": "Failed to upload receipt.",
  "Gagal memuatkan lejar.": "Failed to load ledger.",
  "Gagal menambah sijil.": "Failed to add certificate.",
  "Gagal mencipta akaun pentadbir.": "Failed to create admin account.",
  "Gagal mengaktifkan akaun.": "Failed to activate account.",
  "Gagal menukar bahasa. Sila cuba lagi.": "Failed to change language. Please try again.",
  "Gagal menukar kata laluan.": "Failed to change password.",
  "Gagal menyimpan lejar.": "Failed to save ledger.",
  "Gagal menyimpan rekod.": "Failed to save record.",
  "Gagal menyimpan tetapan zakat.": "Failed to save zakat settings.",
  "Gagal menyimpan. Cuba lagi.": "Failed to save. Try again.",
  "Graf unjuran: nilai akhir {total} dalam {years} tahun": "Projection graph: final value {total} in {years} years",
  "Imbas resit": "Scan receipt",
  "Imbas Resit": "Scan Receipt",
  "Isi automatik daripada gambar resit": "Auto-fill from receipt image",
  "Isi butiran transaksi daripada resit.": "Fill in transaction details from a receipt.",
  "Jemputan tidak sah.": "Invalid invitation.",
  "Jenis transaksi": "Transaction type",
  "JPEG, PNG, WebP atau PDF · maksimum 500KB.": "JPEG, PNG, WebP or PDF · maximum 500KB.",
  "Jumlah (RM)": "Amount (RM)",
  "Jumlah Nilai Pelaburan": "Total Investment Value",
  "Jumlah yang dicarum setiap bulan.": "Amount contributed each month.",
  "Kadar (%)": "Rate (%)",
  "Kadar dividen": "Dividend rate",
  "Kadar dividen (%)": "Dividend rate (%)",
  "Kadar dividen mesti antara 0 dan 50.": "Dividend rate must be between 0 and 50.",
  "Kadar dividen mesti antara 0% dan 30%.": "Dividend rate must be between 0% and 30%.",
  "Kadar dividen tersuai": "Custom dividend rate",
  "Kadar mesti antara 0.1% dan 20%.": "Rate must be between 0.1% and 20%.",
  "Kaedah menentukan asas zakat tunai.": "The method determines the basis for cash zakat.",
  "Kaedah tunai": "Cash method",
  "Kata laluan": "Password",
  "Kata laluan (min. 8 aksara)": "Password (min. 8 characters)",
  "Kata laluan baharu (min. 8 aksara)": "New password (min. 8 characters)",
  "Kata laluan ditetapkan semasa log masuk pertama.": "The password is set at first login.",
  "Kata laluan minimum 8 aksara.": "Password must be at least 8 characters.",
  "Kata laluan semasa": "Current password",
  "Kata laluan tidak sepadan.": "Passwords do not match.",
  "Kelas {kelas}": "Class {kelas}",
  "Kelas A": "Class A",
  "Kelas A: urus zakat sendiri. Kelas B: zakat dividen ditolak 2.57%.": "Class A: manage zakat yourself. Class B: dividend zakat is deducted at 2.57%.",
  "Kelas B": "Class B",
  "Kelas B dikecualikan daripada kiraan.": "Class B is excluded from the calculation.",
  "Kelas zakat": "Zakat class",
  "Kelas zakat mempengaruhi kiraan zakat tahunan.": "Zakat class affects the annual zakat calculation.",
  "Keluarga": "Family",
  "Kemas kini": "Update",
  "Kemaskini": "Update",
  "Kemaskini akaun {name}": "Edit account {name}",
  "Kemaskini akaun keluarga": "Edit family account",
  "Kemaskini butiran rekod lejar {code}.": "Edit ledger record details for {code}.",
  "Kemaskini profil": "Edit profile",
  "Kemaskini profil {name}": "Edit profile {name}",
  "Kemaskini tetapan lejar {code}.": "Edit ledger settings for {code}.",
  "Kembali": "Back",
  "Kira Zakat": "Zakat Counted",
  "Kongsi": "Share",
  "Kongsi akses baharu": "Share new access",
  "Kosongkan untuk guna kadar lalai {rate}%.": "Leave blank to use the default rate of {rate}%.",
  "Label sijil": "Certificate label",
  "Labur semula dividen": "Reinvest dividends",
  "Lejar": "Ledger",
  "Lejar ditambah.": "Ledger added.",
  "Lejar tidak dijumpai.": "Ledger not found.",
  "Letakkan resit di dalam bingkai": "Place the receipt inside the frame",
  "Lihat lejar": "View ledger",
  "Lihat sahaja": "View only",
  "Lihat semua": "View all",
  "Log keluar": "Log out",
  "Log masuk": "Log in",
  "Log masuk gagal.": "Login failed.",
  "Masukkan emel ahli keluarga.": "Enter a family member's email.",
  "Masukkan emel anda.": "Enter your email.",
  "Masukkan emel yang didaftarkan oleh pentadbir keluarga anda.": "Enter the email registered by your family admin.",
  "Masukkan jumlah caruman yang sah.": "Enter a valid contribution amount.",
  "Masukkan jumlah RM yang sah.": "Enter a valid RM amount.",
  "Masukkan kadar dividen yang sah.": "Enter a valid dividend rate.",
  "Masukkan kata laluan untuk akaun ini.": "Enter the password for this account.",
  "Masukkan nilai sijil yang sah.": "Enter a valid certificate value.",
  "Masukkan nisab yang sah (RM0 – RM10,000,000).": "Enter a valid nisab (RM0 – RM10,000,000).",
  "Memuatkan akaun keluarga...": "Loading family accounts...",
  "Memuatkan pecahan BMB...": "Loading BMB breakdown...",
  "Memuatkan Rimbun...": "Loading Rimbun...",
  "Memuatkan...": "Loading...",
  "Menu akaun": "Account menu",
  "Menunggu": "Pending",
  "Menyediakan...": "Setting up...",
  "Menyemak pautan jemputan...": "Checking invitation link...",
  "Menyemak...": "Checking...",
  "Menyimpan...": "Saving...",
  "Minta pentadbir keluarga menambah emel anda.": "Ask a family admin to add your email.",
  "Mod gelap": "Dark mode",
  "Modal dicarum": "Contributed capital",
  "Muat naik": "Upload",
  "Nama dan tarikh lahir digunakan pada semua paparan.": "Name and date of birth are used across all screens.",
  "Nama paparan": "Display name",
  "Nama penuh": "Full name",
  "Nama penuh diperlukan.": "Full name is required.",
  "Nama penuh maksimum 80 aksara.": "Full name must be at most 80 characters.",
  "Nama penuh minimum 2 aksara.": "Full name must be at least 2 characters.",
  "nama@emel.com": "name@email.com",
  "Navigasi utama": "Main navigation",
  "Nilai sijil": "Certificate value",
  "Nilai sijil (RM)": "Certificate value (RM)",
  "Nisab {nisab} · Kadar {rate}% · Kaedah: {method}": "Nisab {nisab} · Rate {rate}% · Method: {method}",
  "Nisab & kadar": "Nisab & rate",
  "Nisab dan kadar digunakan untuk anggaran tahunan.": "Nisab and rate are used for the annual estimate.",
  "Nisab negeri (RM)": "State nisab (RM)",
  "Nisab, kadar dan kaedah zakat": "Nisab, rate and zakat method",
  "No. rujukan (pilihan)": "Reference no. (optional)",
  "No. rujukan terlalu panjang.": "Reference no. is too long.",
  "Nota (pilihan)": "Note (optional)",
  "Nota terlalu panjang.": "Note is too long.",
  "Padam": "Delete",
  "Padam Rekod": "Delete Record",
  "Padam rekod {type} {date}? BMB dan dividen akan dikira semula.": "Delete {type} record dated {date}? BMB and dividends will be recalculated.",
  "Padam rekod ini": "Delete this record",
  "Padam sijil": "Delete certificate",
  "Padam sijil {label}? Tindakan ini tidak boleh dibatalkan.": "Delete certificate {label}? This action cannot be undone.",
  "Gagal. Cuba lagi.": "Something went wrong. Please try again.",
  "Paparan": "Display",
  "Pastikan jumlah dan tarikh kelihatan jelas.": "Make sure the amount and date are clearly visible.",
  "Pautan jemputan tidak sah atau telah tamat tempoh.": "The invitation link is invalid or has expired.",
  "Pegangan": "Holdings",
  "Pegangan dana": "Fund holdings",
  "Pengeluaran": "Withdrawal",
  "Pengguna": "User",
  "Pentadbir": "Admin",
  "Peranan": "Role",
  "Persediaan awal Rimbun": "Rimbun initial setup",
  "Perubahan akan mengira semula BMB dan dividen.": "Changes will recalculate BMB and dividends.",
  "Perubahan nama dikemas kini pada semua paparan.": "Name changes are updated across all screens.",
  "Perubahan tetapan hanya terpakai pada lejar ini.": "Setting changes apply to this ledger only.",
  "Pilih": "Select",
  "Pilih dana": "Select fund",
  "Pilih dana yang tersedia.": "Choose an available fund.",
  "Pilih jenis transaksi": "Select transaction type",
  "Pilih lejar": "Select ledger",
  "Pilih lejar terlebih dahulu.": "Select a ledger first.",
  "Pilih profil": "Select profile",
  "Pilih profil terlebih dahulu.": "Select a profile first.",
  "Pilih tahun kewangan": "Select financial year",
  "Pilih tarikh transaksi.": "Select a transaction date.",
  "Pratonton resit": "Receipt preview",
  "Profil": "Profile",
  "Profil {name} dikemas kini.": "Profile {name} updated.",
  "Profil atau akaun tidak dijumpai.": "Profile or account not found.",
  "Profil keluarga": "Family profiles",
  "Profil aktif": "Active profile",
  "Semua profil": "All profiles",
  "Gabungan semua profil": "Combined across all profiles",
  "Tukar": "Switch",
  "Tukar profil": "Switch profile",
  "Profil tidak dijumpai.": "Profile not found.",
  "Purata BMB": "Average BMB",
  "Rekod": "Record",
  "Rekod dikemas kini.": "Record updated.",
  "Rekod dipadam.": "Record deleted.",
  "Rekod disimpan.": "Record saved.",
  "Rekod lain dalam lejar ini tidak terjejas.": "Other records in this ledger are not affected.",
  "Rekod transaksi baharu untuk lejar.": "New transaction record for the ledger.",
  "Resit dimuat naik. Sila isi butiran secara manual.": "Receipt uploaded. Please fill in the details manually.",
  "Rimbun — ke Ringkasan": "Rimbun — go to Overview",
  "Rimbun ialah alat pengurusan kewangan peribadi bebas (self-hosted) dan tidak berafiliasi dengan ASNB atau PNB.": "Rimbun is a free, self-hosted personal finance tool and is not affiliated with ASNB or PNB.",
  "Ringkasan": "Overview",
  "Ringkasan unjuran": "Projection overview",
  "Ringkasan zakat": "Zakat overview",
  "Rujukan": "Reference",
  "Sahkan kata laluan": "Confirm password",
  "Saiz fail terlalu besar. Maksimum 5MB.": "File size is too large. Maximum 5MB.",
  "Saiz fail terlalu besar. Maksimum 500KB.": "File size is too large. Maximum 500KB.",
  "Sasaran caruman bulanan": "Monthly contribution target",
  "Sasaran caruman bulanan mesti 0 atau lebih.": "Monthly contribution target must be 0 or more.",
  "Satu lejar bagi setiap dana dalam setiap profil.": "One ledger per fund in each profile.",
  "Semak butiran sebelum menyimpan rekod.": "Review the details before saving the record.",
  "Semakan emel gagal.": "Email check failed.",
  "Sembunyikan jumlah": "Hide amounts",
  "Semua": "All",
  "Sijil ASBF": "ASBF Certificates",
  "Sijil ASBF 1": "ASBF Certificate 1",
  "Sijil ASBF ditambah.": "ASBF certificate added.",
  "Sijil dipadam.": "Certificate deleted.",
  "Sijil pembiayaan yang dikaitkan dengan lejar ini.": "Financing certificates linked to this ledger.",
  "Simpan": "Save",
  "Simpan & Kira": "Save & Calculate",
  "Simpan kata laluan baharu": "Save new password",
  "Simpan Rekod": "Save Record",
  "Simpanan / Harta": "Savings / Assets",
  "Simulasi pertumbuhan 1–100 tahun": "1–100 year growth simulation",
  "Sistem": "System",
  "Sub-profil": "Sub-profile",
  "Sub-profil · {count} lejar": "Sub-profile · {count} ledgers",
  "Sub-profil {name} ditambah.": "Sub-profile {name} added.",
  "Sub-profil anak · {count} lejar": "Child sub-profile · {count} ledgers",
  "Sub-profil baharu": "New sub-profile",
  "Sub-profil untuk ahli keluarga di bawah jagaan anda.": "Sub-profiles for family members in your care.",
  "Tahun kewangan": "Financial year",
  "Tambah": "Add",
  "Tambah ahli keluarga": "Add family member",
  "Tambah Ahli Keluarga": "Add Family Member",
  "Tambah Lejar": "Add Ledger",
  "Tambah rekod": "Add record",
  "Tambah Rekod": "Add Record",
  "Tambah sijil": "Add certificate",
  "Tambah sijil ASBF": "Add ASBF certificate",
  "Tambah sub-profil dahulu untuk berkongsi akses.": "Add a sub-profile first to share access.",
  "Tangkap Resit": "Capture Receipt",
  "Tarikh": "Date",
  "Tarikh lahir": "Date of birth",
  "Tarikh lahir tidak sah.": "Invalid date of birth.",
  "Tarikh mula": "Start date",
  "Tempoh": "Duration",
  "Terima jemputan": "Accept invitation",
  "Terkini": "Up to date",
  "Teruskan": "Continue",
  "Tetapan": "Settings",
  "Tetapan lejar": "Ledger settings",
  "Tetapan lejar disimpan.": "Ledger settings saved.",
  "Tetapan zakat": "Zakat settings",
  "Tetapan Zakat": "Zakat Settings",
  "Tetapan zakat disimpan.": "Zakat settings saved.",
  "Tetapkan & Log Masuk": "Set & Log In",
  "Tetapkan kata laluan": "Set password",
  "Tetapkan semula & Log Masuk": "Reset & Log In",
  "Tetapkan semula kata laluan": "Reset password",
  "Tetapkan kata laluan untuk akaun Rimbun baharu anda.": "Set a password for your new Rimbun account.",
  "Tiada lejar lagi pada profil ini.": "No ledgers on this profile yet.",
  "Tidak perlu emel untuk log masuk": "No email needed to log in",
  "Transaksi": "Transactions",
  "Tukar bahasa untuk semua skrin": "Change language for all screens",
  "Tukar kata laluan": "Change password",
  "Tunai (Kelas A)": "Cash (Class A)",
  "Tunjukkan jumlah": "Show amounts",
  "Tutup": "Close",
  "Tutup menu akaun": "Close account menu",
  "Unjuran": "Projection",
  "Untuk mod Konsisten dalam unjuran.": "For Consistent mode in the projection.",
  "Urus lejar": "Manage ledgers",
  "Urus sub-profil dan akses keluarga": "Manage sub-profiles and family access",
  "Versi baharu Rimbun tersedia. Kemas kini sekarang?": "A new version of Rimbun is available. Update now?",
  "Versi Rimbun": "Rimbun version",
  "Zakat": "Zakat",
  "Zakat atas dividen sahaja": "Zakat on dividends only",
  "Zakat atas jumlah simpanan dan harta": "Zakat on total savings and assets",
  "Zakat Kelas A": "Class A Zakat",
  "Zakat Kelas A tidak ditolak automatik.": "Class A zakat is not deducted automatically.",
};

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** English singular forms for count-based labels. */
const EN_SINGULAR: Record<string, string> = {
  "{count} dana": "{count} fund",
  "{count} profil": "{count} profile",
  "{count} lejar": "{count} ledger",
  "Akaun utama · {count} lejar": "Main account · {count} ledger",
  "Sub-profil · {count} lejar": "Sub-profile · {count} ledger",
  "Sub-profil anak · {count} lejar": "Child sub-profile · {count} ledger",
};

export function makeTranslator(lang: Lang): Translate {
  return (key, vars) => {
    const singular = lang === "en" && vars?.count === 1 ? EN_SINGULAR[key] : undefined;
    const template = lang === "en" ? (singular ?? EN[key] ?? key) : key;
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (_, name: string) =>
      vars[name] === undefined ? `{${name}}` : String(vars[name]),
    );
  };
}

const I18nContext = createContext<{ lang: Lang; t: Translate }>({
  lang: "ms",
  t: makeTranslator("ms"),
});

export function I18nProvider({
  lang,
  children,
}: {
  lang: Lang;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ lang, t: makeTranslator(lang) }), [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

const MS_MONTHS = [
  "Jan",
  "Feb",
  "Mac",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Ogos",
  "Sep",
  "Okt",
  "Nov",
  "Dis",
];
const EN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MS_DAYS = ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"];
const EN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function parseIso(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatShortDate(iso: string, lang: Lang): string {
  const date = parseIso(iso);
  if (!date) return iso;
  const months = lang === "en" ? EN_MONTHS : MS_MONTHS;
  return `${String(date.getDate()).padStart(2, "0")} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatLongDate(date: Date, lang: Lang): string {
  const days = lang === "en" ? EN_DAYS : MS_DAYS;
  const months = lang === "en" ? EN_MONTHS : MS_MONTHS;
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function greetingForNow(lang: Lang): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return lang === "en" ? "Good morning" : "Selamat pagi";
  }
  if (hour >= 12 && hour < 15) {
    return lang === "en" ? "Good afternoon" : "Selamat tengah hari";
  }
  if (hour >= 15 && hour < 19) {
    return lang === "en" ? "Good afternoon" : "Selamat petang";
  }
  return lang === "en" ? "Good evening" : "Selamat malam";
}

export function txnTypeText(type: string, t: Translate): string {
  switch (type) {
    case "DEPOSIT":
      return t("Caruman");
    case "WITHDRAWAL":
      return t("Pengeluaran");
    case "ZAKAT_PAYMENT":
      return t("Bayaran Zakat");
    case "DIVIDEND_REINVEST":
      return t("Dividen Dilabur Semula");
    case "OPENING_BALANCE":
      return t("Baki Awal");
    default:
      return type;
  }
}

export function roleText(role: string, t: Translate): string {
  if (role === "ADMIN") return t("Pentadbir");
  return t("Pengguna");
}

/** Short human-facing fund codes used by the redesigned screens. */
export function fundCodeText(code: string): string {
  switch (code) {
    case "ASB3_DIDIK":
      return "ASB3";
    case "ASM2_WAWASAN":
      return "ASM2";
    case "ASM3":
      return "ASM3";
    default:
      return code;
  }
}

/** Day-first format without zero padding, used in transaction rows and context cards. */
export function formatShortDateCompact(iso: string, lang: Lang): string {
  const date = parseIso(iso);
  if (!date) return iso;
  const months = lang === "en" ? EN_MONTHS : MS_MONTHS;
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}
