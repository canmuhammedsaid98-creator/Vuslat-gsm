# VUSLAT GSM

Siyah-altın tasarımlı, iPhone ve Android tarayıcılarında çalışabilen PWA stok/satış takip uygulaması başlangıç projesi.

## İçindekiler
- Kullanıcı adı + şifre ile giriş (Supabase Auth üzerinden)
- Yönetici hesabı ve çalışan profilleri
- Ortak ürün/stok listesi ve ürün fotoğrafı yükleme
- Satış kaydı ve stoktan atomik düşme
- Gider kaydı
- İşlem geçmişi
- Satış kârı / gider / net sonuç özeti

## Önemli
Bu paket uygulamanın kaynak kodudur. Henüz internette yayınlanmış veya bir veritabanına bağlanmış değildir. Bir Supabase projesi ve web hosting hesabı bağlanmadan çalışanlar farklı telefonlardan ortak veri göremez. Gerçek kullanıcı hesapları ve veriler için aşağıdaki kurulum gerekir.

## Kurulum
1. Supabase'de yeni bir proje oluştur.
2. Supabase > SQL Editor bölümünde `supabase/schema.sql` dosyasının tamamını çalıştır.
3. Supabase > Authentication > Users bölümünde ilk kullanıcıyı oluştur:
   - Email: `mc23@login.vuslatgsm.invalid`
   - Password: kendin belirleyeceğin güçlü bir şifre
4. Oluşan kullanıcının UUID'sini kopyala. SQL Editor'de şu komutu kendi UUID'nle çalıştır:
   ```sql
   insert into public.profiles(id,username,role)
   values ('BURAYA-UUID','mc23','admin');
   ```
5. Supabase Project Settings > API bölümünden Project URL ve anon/public key değerlerini al.
6. Proje klasöründe `.env` dosyası oluştur:
   ```env
   VITE_SUPABASE_URL=https://PROJE-KODUN.supabase.co
   VITE_SUPABASE_ANON_KEY=SUPABASE_ANON_PUBLIC_KEY
   ```
7. Bilgisayarda Node.js kurulu olmalı. Terminalde:
   ```bash
   npm install
   npm run dev
   ```
8. Yayınlamak için Vercel veya Netlify gibi bir hosting servisine bağla; aynı iki `VITE_` ortam değişkenini hosting ayarlarına ekle.
9. Yayındaki HTTPS adresini iPhone/Android'de aç. iPhone Safari'de Paylaş > Ana Ekrana Ekle; Android Chrome'da menü > Uygulamayı yükle.

## Çalışan hesabı açma
Yönetici girişi yaptıktan sonra Çalışanlar sekmesinden kullanıcı adı ve en az 8 karakterli şifreyle çalışan hesabı oluşturulabilir.

## Güvenlik notları
- `anon/public` anahtarı istemci tarafında kullanılabilir; `service_role` anahtarını asla web uygulamasına koyma.
- İlk yönetici hesabının şifresini güçlü ve benzersiz seç.
- Bu sürümde çalışanlar tam yetkilidir; herkes ürünleri, satışları, giderleri ve raporları görebilir.
- Gerçek kullanıma almadan önce yedekleme, iade akışı, kasa/ödeme türü, barkod, vergi/fatura ve test süreçleri eklenmelidir.
- Yönetici hesabı `mc23` olarak önceden tanımlanmıştır; şifreyi sen belirleyeceksin.
