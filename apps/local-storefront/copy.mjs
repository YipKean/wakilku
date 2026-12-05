const languages = ["ms-MY", "en-MY", "zh-Hans-MY", "ta-MY"];
const copy = {
  importSample: "Import salinan Ah Bakes|Import saved Ah Bakes page|导入已保存的 Ah Bakes 页面|சேமித்த Ah Bakes பக்கத்தை இறக்குமதி செய்",
  manualDraft: "Edit draf secara manual|Edit draft manually|手动编辑草稿|வரைவை நேரடியாகத் திருத்து",
  import_held: "Import ditangguhkan untuk semakan. Anda masih boleh mengedit draf secara manual.|Import held for screening. You can still edit the private draft manually.|导入待审核，仍可手动编辑私有草稿。|இறக்குமதி சரிபார்ப்புக்காகக் காத்திருக்கிறது. தனிப்பட்ட வரைவை நேரடியாகத் திருத்தலாம்.",
  import_blocked: "Sumber ini disekat. Anda masih boleh mengedit draf secara manual.|This source was blocked. You can still edit the private draft manually.|此来源已被拦截，仍可手动编辑私有草稿。|இந்த மூலம் தடுக்கப்பட்டது. தனிப்பட்ட வரைவை நேரடியாகத் திருத்தலாம்.",
  selectAvailability: "Pilih ketersediaan|Choose availability|选择供货情况|கிடைக்கும் நிலையைத் தேர்ந்தெடு",
  productsList:"Produk|Products|商品|பொருட்கள்",
  addListing:"Tambah produk|Add product|添加商品|பொருள் சேர்",
  categoryLabel:"Kategori|Category|类别|வகை",
  cancelEntry:"Batal|Cancel|取消|ரத்து",
  popupHelp: "Benarkan tetingkap timbul dan cuba lagi, atau buka halaman ini dalam Chrome.|Allow pop-ups and try again, or open this page in Chrome.|请允许弹出窗口后重试，或在 Chrome 中打开此页面。|பாப்-அப் சாளரங்களை அனுமதித்து மீண்டும் முயலவும் அல்லது இந்தப் பக்கத்தை Chrome இல் திறக்கவும்.",
  enquiries: "Pertanyaan pembeli|Buyer enquiries|买家咨询|வாங்குபவர்களின் கேள்விகள்",
  emptyInbox: "Belum ada pertanyaan pembeli.|No buyer enquiries yet.|暂时没有买家咨询。|வாங்குபவர்களிடமிருந்து இன்னும் கேள்விகள் வரவில்லை.",
  refreshInbox: "Muat semula|Refresh|刷新|புதுப்பி",
  olderEnquiries: "Lihat pertanyaan terdahulu|Show older enquiries|查看更早的咨询|முந்தைய கேள்விகளைக் காட்டு",
  enquiry_availability: "Ketersediaan produk|Product availability|商品有货吗？|பொருள் கிடைக்குமா?",
  enquiry_pack_options: "Pilihan pek|Pack options|有哪些包装规格？|என்ன பொட்டல அளவுகள் உள்ளன?",
  enquiry_pickup: "Pengambilan sendiri|Pickup|可以自取吗？|நேரில் பெற முடியுமா?",
  receivedAt: "Diterima|Received|收到时间|பெறப்பட்ட நேரம்",
  productReference: "Rujukan produk|Product reference|商品编号|பொருள் எண்",
  enquiryReference: "Rujukan|Reference|咨询编号|குறிப்பு எண்",
  markHandled: "Tandakan selesai|Mark handled|标为已处理|கையாண்டதாகக் குறி",
  handled: "Selesai|Handled|已处理|கையாளப்பட்டது",

  shopsNav: "Kedai|Shops|店铺|கடைகள்",
  ordersNav: "Pesanan|Orders|订单|ஆர்டர்கள்",
  linkNameRequired: "Masukkan tajuk yang akan dilihat pelanggan.|Enter the title customers will see.|请填写顾客会看到的标题。|வாடிக்கையாளர்கள் பார்க்கும் தலைப்பை உள்ளிடுங்கள்.",
  linkUrlRequired: "Tampal pautan HTTPS sebenar ke halaman tujuan.|Paste a real HTTPS link to the destination page.|请粘贴目标页面的有效 HTTPS 链接。|செல்ல வேண்டிய பக்கத்தின் உண்மையான HTTPS இணைப்பை ஒட்டுங்கள்.",
  linkDuplicate: "Destinasi ini sudah disenaraikan. Pilih pautan lain atau buang baris ini.|This destination is already listed. Change the link or remove this row.|此链接已存在。请更换链接或删除这一行。|இந்த இணைப்பு ஏற்கெனவே உள்ளது. மாற்றவும் அல்லது இந்த வரிசையை நீக்கவும்.",
  mapConsentNeeded: "Benarkan pautan peta dipaparkan atau buang pautan peta ini.|Allow public map links below or remove this map.|请在下方允许公开地图链接，或移除此地图。|கீழே வரைபடத்தைப் பகிர அனுமதியுங்கள் அல்லது இந்த இணைப்பை நீக்குங்கள்.",
  privateSavedNext: "Draf disimpan. Semak pautan sebelum menerbitkannya.|Private draft saved. Review the links before publishing.|私密草稿已保存。发布前请核对链接。|தனிப்பட்ட வரைவு சேமிக்கப்பட்டது. வெளியிடும் முன் இணைப்புகளைச் சரிபாருங்கள்.",
  returnOwner: "Log masuk untuk mengurus kedai anda.|Sign in to manage your shop.|登录管理你的店铺。|உங்கள் கடையை நிர்வகிக்க உள்நுழையுங்கள்.",
  yourAgents: "Pembantu kedai anda|Your shop assistants|店铺助手|உங்கள் கடை உதவியாளர்கள்",
  sourceAgent: "Baca pautan kedai|Read a shop link|读取店铺链接|கடை இணைப்பைப் படி",
  accountHelp: "Pilih akaun yang mempunyai akses kepada kedai anda.|Choose the account linked to your shop.|选择有店铺权限的账号。|உங்கள் கடையுடன் இணைந்த கணக்கைத் தேர்ந்தெடுங்கள்.",
  sourceHelp: "Tampal pautan HTTPS ke halaman awam kedai atau produk anda.|Paste the HTTPS link to your public shop or product page.|粘贴店铺或商品公开页面的 HTTPS 链接。|உங்கள் பொது கடை அல்லது பொருள் பக்கத்தின் HTTPS இணைப்பை ஒட்டுங்கள்.",
  readSource: "Baca halaman|Read page|读取页面|பக்கத்தைப் படி",
  readingPage: "Sedang membaca halaman|Reading page|正在读取页面|பக்கத்தைப் படிக்கிறது",
  savingItem: "Menyimpan produk peribadi…|Saving private product…|正在保存私密商品…|தனிப்பட்ட பொருளைச் சேமிக்கிறது…",
  productFound: "Produk ditemui|Products found|找到的商品|கிடைத்த பொருட்கள்",
  chooseProduct: "Pilih produk|Choose product|选择商品|பொருளைத் தேர்ந்தெடு",
  missingTerms: "Semak butiran halaman dan isi maklumat jualan yang tiada.|Check the details from the page and fill in the missing selling terms.|核对网页上的商品信息，补全销售条件。|பக்கத்திலிருந்து கிடைத்த விவரங்களைச் சரிபார்த்து விடுபட்ட விற்பனைத் தகவல்களை நிரப்புங்கள்.",
  sellerCategory: "Kategori|Category|类别|வகை",
  merchantName: "Nama kedai|Shop name|店铺名称|கடையின் பெயர்",
  merchantDescription: "Penerangan kedai|Shop description|店铺简介|கடையின் விளக்கம்",
  noOffers: "Tiada produk dapat dibaca. Cuba pautan terus ke halaman produk.|No product details were found. Try a direct product page.|未找到商品信息。请试试商品详情页的链接。|பொருள் விவரங்கள் கிடைக்கவில்லை. நேரடிப் பொருள் பக்க இணைப்பை முயலுங்கள்.",
  readFailed: "Halaman ini tidak dapat dibaca. Semak pautan atau cuba halaman produk lain.|This page could not be read. Check the link or try a different product page.|无法读取此页。请核对链接或试试其他商品页。|இந்தப் பக்கத்தைப் படிக்க முடியவில்லை. இணைப்பைச் சரிபார்க்கவும் அல்லது வேறு பொருள் பக்கத்தை முயலவும்.",
  invalid_source_url: "Masukkan pautan HTTPS awam yang sah.|Enter a valid public HTTPS link.|请输入有效的公开 HTTPS 链接。|சரியான பொது HTTPS இணைப்பை உள்ளிடுங்கள்.",
  anotherSource: "Baca halaman lain|Read another page|读取其他页面|வேறொரு பக்கத்தைப் படி",
  previousProducts: "Produk yang telah diimport|Your imported products|已导入的商品|இறக்குமதி செய்த பொருட்கள்",
  artWorking: "Menjana ilustrasi…|Generating illustration…|正在生成插画…|விளக்கப்படம் உருவாகிறது…",
  artCaption: "Ilustrasi yang dijana · pratonton peribadi|Generated illustration · private preview|生成的插画 · 仅自己可见|உருவாக்கப்பட்ட விளக்கப்படம் · தனிப்பட்ட முன்னோட்டம்",
  artError: "Ilustrasi tidak dapat dimuatkan. Butiran produk anda disimpan.|The illustration is unavailable. Your product details are saved.|暂时无法显示插画，商品资料已保存。|விளக்கப்படம் கிடைக்கவில்லை. உங்கள் பொருள் விவரங்கள் சேமிக்கப்பட்டுள்ளன.",
  artChanged: "Sumber produk telah berubah. Buka semula pratonton semasa.|The product source changed. Reopen its current preview.|商品来源已更改，请重新打开当前预览。|பொருளின் மூலம் மாறிவிட்டது. தற்போதைய முன்னோட்டத்தை மீண்டும் திறக்கவும்.",
  artRate: "Penjana ilustrasi sedang sibuk. Cuba sebentar lagi.|The illustration service is busy. Try again shortly.|插画服务繁忙，请稍后重试。|விளக்கப்படச் சேவை இப்போது பிஸியாக உள்ளது. சிறிது நேரம் கழித்து முயலுங்கள்.",
  mapTitle: "Peta kedai|Shop map|店铺地图|கடை வரைபடம்",
  mapHidden: "Tiada pautan peta awam yang disahkan.|No public map link has been confirmed.|尚未确认公开地图链接。|பொது வரைபட இணைப்பு இன்னும் உறுதிசெய்யப்படவில்லை.",
  mapObserved: "Pautan peta pada halaman asal · peribadi|Map link found on the source page · private|来源页面上的地图链接 · 仅自己可见|மூலப் பக்கத்தில் கிடைத்த வரைபட இணைப்பு · தனிப்பட்டது",
  mapOpen: "Buka peta|Open map|打开地图|வரைபடத்தைத் திற",
  mapEdit: "Semak pautan dan kebenaran peta|Review map links and consent|核对地图链接和公开设置|வரைபட இணைப்புகளையும் அனுமதியையும் சரிபார்",
  pendingItem: "Belum diterbitkan|Private draft|待发布的草稿|தனிப்பட்ட வரைவு",
  savedPrivate: "Simpan produk peribadi|Save private product|保存私密商品|தனிப்பட்ட பொருளைச் சேமி",
  sourceBlocked: "Laman asal menyekat bacaan halaman ini.|The source site blocked access to this page.|来源网站拒绝了读取请求。|மூலத் தளம் இந்தப் பக்கத்திற்கான அணுகலைத் தடுத்துள்ளது.",
  openDesk: "Buka pembantu penjual|Open seller assistant|打开卖家助手|விற்பனையாளர் உதவியாளரைத் திற",
  deskPrompt: "Mesej tentang produk|Message about your product|输入商品消息|பொருளைப் பற்றிய செய்தி",
  desk_no_product: "Tambah produk pertama anda.|Add your first product.|添加你的第一件商品。|உங்கள் முதல் பொருளைச் சேர்க்கவும்.",
  desk_incomplete: "Lengkapkan nama, harga dan unit untuk satu produk.|Finish the name, price and unit for one product.|请填写一件商品的名称、价格和单位。|ஒரு பொருளின் பெயர், விலை மற்றும் அலகை நிரப்பவும்.",
  deskSaved: "Draf disimpan|Private draft saved|私密草稿已保存|தனிப்பட்ட வரைவு சேமிக்கப்பட்டது",
  deskSend: "Hantar mesej|Send message|发送消息|செய்தியை அனுப்பு",
  deskIntro: "Bincangkan produk ini dengan pembantu penjual. Draf perbualan disimpan sepanjang sesi anda.|Work on this product with your seller assistant. The conversation draft lasts for this sign-in.|和卖家助手一起修改这款商品。对话草稿会保留到本次登录结束。|இந்தப் பொருளை விற்பனையாளர் உதவியாளருடன் திருத்துங்கள். இந்த உள்நுழைவின்போது உரையாடல் வரைவு சேமிக்கப்படும்.",
  deskReviewed: "Semakan draf perbualan selesai|Conversation draft reviewed|对话草稿已核对|உரையாடல் வரைவு சரிபார்க்கப்பட்டது",
  deskReview: "Sahkan draf perbualan|Confirm conversation draft|确认对话草稿|உரையாடல் வரைவை உறுதிசெய்",
  deskReload: "Muat semula draf produk|Reload product draft|重新载入商品草稿|பொருள் வரைவை மீண்டும் ஏற்று",
  desk_rejected: "Tindakan ini tidak dapat digunakan pada draf semasa. Semak nilai dan versi terkini.|This action could not be applied to the current draft. Check the values and revision.|无法对当前草稿执行此操作，请核对内容和版本。|தற்போதைய வரைவில் இதைச் செய்ய முடியவில்லை. மதிப்புகளையும் பதிப்பையும் சரிபாருங்கள்.",
  desk_stale: "Draf produk sudah berubah. Muat semula sebelum menyemak.|The product draft changed. Reload it before reviewing.|商品草稿已有更新，请重新载入再核对。|பொருள் வரைவு மாறிவிட்டது. சரிபார்க்கும் முன் மீண்டும் ஏற்றுங்கள்.",
  desk_busy: "Tunggu tindakan terdahulu selesai.|Wait for the previous action to finish.|请等待上一步操作完成。|முந்தைய செயல் முடியும் வரை காத்திருங்கள்.",
  desk_first_release: "Selesaikan persediaan kedai untuk terbitan pertama.|Finish storefront setup for the first publication.|首次发布请先完成店铺设置。|முதல் வெளியீட்டிற்கு கடை அமைப்பை முடிக்கவும்.",
  setupShop: "Sediakan kedai|Set up storefront|设置店铺|கடையை அமை",
  sellerBot: "Pembantu penjual|Seller assistant|卖家助手|விற்பனையாளர் உதவியாளர்",
  claimTitle: "Kedai anda sudah ditemui|Here’s your shop|找到你的店铺了|உங்கள் கடை இதோ",
  claimHelp: "Akaun ini mempunyai akses penjual ke kedai ini. Tuntut kedai untuk mula menyediakan halaman anda.|Your account has seller access to this shop. Claim it to start setting up your storefront.|你的账号有这家店的卖家权限。认领后即可设置店铺。|இந்தக் கடைக்கு உங்கள் கணக்கில் விற்பனையாளர் அனுமதி உள்ளது. அமைப்பைத் தொடங்கக் கடையை உரிமைகோருங்கள்.",
  claimShop: "Tuntut kedai ini|Claim this shop|认领这家店|இந்தக் கடையை உரிமைகோர்",
  askLink: "Apakah pautan kedai anda?|What’s your shop link?|你的店铺链接是什么？|உங்கள் கடையின் இணைப்பு என்ன?",
  buildPreview: "Bina pratonton peribadi|Build private preview|生成私密预览|தனிப்பட்ட முன்னோட்டத்தை உருவாக்கு",
  previewShop: "Pratonton peribadi|Private storefront preview|店铺私密预览|கடையின் தனிப்பட்ட முன்னோட்டம்",
  needAvailability: "Halaman asal tidak menyatakan cara produk dibekalkan. Bagaimanakah pelanggan boleh memesannya?|The source doesn’t list availability. How can customers order this product?|来源页面未说明供货情况。顾客可以怎样订购这款商品？|மூலப் பக்கத்தில் இருப்பு விவரம் இல்லை. வாடிக்கையாளர்கள் இதை எப்படி வாங்கலாம்?",
  fixTerms: "Isi butiran yang tiada|Add missing detail|补充缺失信息|விடுபட்ட விவரத்தைச் சேர்",
  adjustTerms: "Edit butiran|Edit details|修改详情|விவரங்களைத் திருத்து",
  availability: "Ketersediaan|Availability|供货情况|இருப்பு நிலை",
  chooseAvailability: "Pilih ketersediaan|Choose availability|请选择供货情况|இருப்பு நிலையைத் தேர்ந்தெடு",
  reviewStore: "Semak kedai|Review storefront|核对店铺|கடையைச் சரிபார்",
  confirmStore: "Sahkan dan terbitkan kedai|Confirm and publish storefront|确认并发布店铺|உறுதிசெய்து கடையை வெளியிடு",
  reviewPublic: "Selepas anda sahkan, pelanggan boleh melihat kedai dan produk ini.|Once you confirm, buyers can see this shop and product.|确认后，顾客就能看到这家店和这款商品。|நீங்கள் உறுதிசெய்ததும் கடையையும் இந்தப் பொருளையும் வாடிக்கையாளர்கள் பார்க்கலாம்.",
  storeLive: "Kedai anda kini dibuka|Your storefront is public|店铺已公开|உங்கள் கடை வெளியாகிவிட்டது",
  returnPreview: "Kembali ke pratonton|Back to preview|返回预览|முன்னோட்டத்திற்குத் திரும்பு",
  savedDetails: "Butiran disimpan dalam draf peribadi.|Details saved to your private draft.|详情已保存到私密草稿。|விவரங்கள் தனிப்பட்ட வரைவில் சேமிக்கப்பட்டன.",
  businessVersion: "Versi kedai|Shop revision|店铺版本|கடைப் பதிப்பு",
  setupArea: "Kawasan perkhidmatan|Service area|服务地区|சேவைப் பகுதி",
  sectionHeading: "Bahagian yang boleh ditambah|Suggested sections|建议添加的栏目|சேர்க்கக்கூடிய பகுதிகள்",
  profileProgress: "Asas kedai lengkap|Storefront essentials complete|已完成的店铺基本资料|பூர்த்தியான கடை விவரங்கள்",
  section_contact: "Hubungi kedai|Contact the shop|联系店铺|கடையைத் தொடர்புகொள்ள",
  reason_contact: "Beri pelanggan cara untuk bertanya sebelum membeli.|Give buyers a way to ask before they order.|方便买家在下单前咨询。|வாங்கும் முன் கேள்வி கேட்க உதவுங்கள்.",
  section_marketplace: "Pesan dalam talian|Order online|在线下单|இணையத்தில் ஆர்டர்",
  reason_marketplace: "Pautkan halaman pesanan anda.|Link directly to your ordering page.|链接到你的下单页面。|உங்கள் ஆர்டர் பக்கத்தை இணைக்கவும்.",
  section_social: "Media sosial|Social profiles|社交账号|சமூக ஊடகங்கள்",
  reason_social: "Kongsi akaun sosial rasmi kedai.|Help buyers find your shop’s official accounts.|方便买家找到店铺的官方账号。|உங்கள் கடையின் அதிகாரப்பூர்வ கணக்குகளை இணைக்கவும்.",
  addSection: "Tambah|Add|添加|சேர்",
  observedLinks:
    "Pautan dari kedai ini|Links from this storefront|原店铺的链接|இந்தக் கடையின் இணைப்புகள்",
  clearSearch: "Kosongkan carian|Clear search|清除搜索|தேடலை அழி",
  improve: "Tambah baik kedai|Improve storefront|完善店铺|கடையை மேம்படுத்து",
  tip_description:
    "Terangkan apa yang kedai anda jual.|Describe what your shop sells.|写明店铺主营什么。|உங்கள் கடையில் என்ன விற்கிறீர்கள் என்பதை எழுதுங்கள்.",
  tip_catalogue:
    "Paparkan produk pertama anda.|List your first product.|发布第一件商品。|முதல் பொருளைப் பட்டியலிடுங்கள்.",
  tip_productDetails:
    "Nyatakan butiran produk selain namanya.|Add details beyond the product name.|补充商品名称以外的细节。|பெயருடன் பொருளின் விவரங்களையும் சேருங்கள்.",
  tip_productUnits:
    "Nyatakan unit jualan dan saiz pek.|Specify the selling unit and pack size.|写明销售单位和每份数量。|விற்பனை அலகையும் பொட்டல அளவையும் குறிப்பிடுங்கள்.",
  tip_shopLinks:
    "Tambah pautan sebenar untuk menghubungi atau mengikuti kedai.|Add a working link to contact or follow the shop.|添加顾客能联系或关注店铺的真实链接。|கடையைத் தொடர்புகொள்ள அல்லது பின்தொடர ஓர் இணைப்பைச் சேருங்கள்.",
  tip_serviceArea:
    "Jika sesuai, nyatakan kawasan perkhidmatan anda.|If relevant, name the area you serve.|如有需要，可注明服务地区。|பொருந்தினால் சேவை வழங்கும் பகுதியைக் குறிப்பிடுங்கள்.",
  editLinks:
    "Edit pautan kedai|Edit shop links|编辑店铺链接|கடை இணைப்புகளைத் திருத்து",
  shopLinks: "Pautan kedai|Shop links|店铺链接|கடை இணைப்புகள்",
  savedLinks:
    "Pautan awam dikemas kini.|Public shop links updated.|公开店铺链接已更新。|பொதுக் கடை இணைப்புகள் புதுப்பிக்கப்பட்டன.",
  channel: "Saluran|Channel|渠道|வகை",
  title: "Tajuk pautan|Link title|链接名称|இணைப்பின் பெயர்",
  destination:
    "Alamat pautan (HTTPS)|Destination (HTTPS)|目标网址（HTTPS）|இணைய முகவரி (HTTPS)",
  social: "Media sosial|Social media|社交平台|சமூக ஊடகம்",
  contactChannel:
    "Mesej atau hubungi|Messaging or contact|私信或联系|செய்தி அல்லது தொடர்பு",
  custom:
    "Peta, tempahan atau pautan lain|Map, booking or custom|地图、预约或其他|வரைபடம், முன்பதிவு அல்லது பிற இணைப்பு",
  website: "Laman web|Website|网站|இணையதளம்",
  marketplace: "Pasaran dalam talian|Marketplace|购物平台|இணையச் சந்தை",
  addLink: "Tambah pautan|Add link|添加链接|இணைப்பைச் சேர்",
  removeLink: "Buang pautan|Remove link|移除链接|இணைப்பை நீக்கு",
  publicLocation:
    "Benarkan pautan peta di kedai awam|Allow map links on the public storefront|允许在公开店铺展示地图链接|பொதுக் கடைப் பக்கத்தில் வரைபட இணைப்புகளை அனுமதி",
  privateLocation:
    "Pautan peta tidak dibenarkan|Map links are disabled|未允许展示地图链接|வரைபட இணைப்புகளுக்கு அனுமதி இல்லை",
  visibleLocation:
    "Pautan peta dibenarkan|Map links are allowed|已允许展示地图链接|வரைபட இணைப்புகளுக்கு அனுமதி உண்டு",
  reviewLinks:
    "Semak pautan kedai|Review shop links|核对店铺链接|கடை இணைப்புகளைச் சரிபார்",
  confirmLinks:
    "Sahkan pautan awam|Confirm public links|确认公开链接|பொது இணைப்புகளை உறுதிசெய்",
  emptyLinks:
    "Tiada pautan kedai.|No shop links.|暂无店铺链接。|கடை இணைப்புகள் இல்லை.",
  privateLinks:
    "Pautan draf kekal peribadi sehingga anda mengesahkannya.|Draft links stay private until you confirm them.|确认前，草稿链接仅自己可见。|உறுதிசெய்யும்வரை வரைவு இணைப்புகள் தனிப்பட்டதாக இருக்கும்.",
  linkError:
    "Semak tajuk, alamat HTTPS dan tetapan lokasi bagi pautan peta.|Check link titles, HTTPS destinations and location permission for map links.|请检查链接名称、HTTPS 网址和地图的位置公开设置。|பெயர், HTTPS முகவரி மற்றும் வரைபடத்திற்கான இருப்பிட அனுமதியைச் சரிபாருங்கள்.",
  shopUnit: "Unit jualan|Selling unit|销售单位|விற்பனை அலகு",
  packSize: "Bilangan setiap unit|Quantity per unit|每份数量|ஓர் அலகின் எண்ணிக்கை",
  returnDraft: "Kembali ke draf|Back to draft|返回草稿|வரைவுக்குத் திரும்பு",

  manageListing: "Penyenaraian kedai|Shop listing|店铺商品|கடைப் பட்டியல்",
  allSources: "Direktori kedai|Store directory|店铺目录|கடை அடைவு",
  directoryScope:
    "Semak butiran daripada kedai lain. Sumber ini hanya boleh dilihat dalam ruang penjual.|Browse details from other storefronts. These sources are private to the seller workspace.|浏览其他店铺的公开资料。此目录仅在卖家工作区可见。|பிற கடைகளிலிருந்து பெறப்பட்ட விவரங்களைப் பாருங்கள். இந்த ஆதாரங்கள் விற்பனையாளர் பகுதியில் மட்டுமே தெரியும்.",
  observed:
    "Maklumat sumber · belum disahkan oleh penjual|Source observation · seller confirmation pending|来源记录 · 商家尚未确认|ஆதாரப் பதிவு · விற்பனையாளர் உறுதிப்படுத்தவில்லை",
  visitSource:
    "Buka laman asal|Visit original storefront|查看原店铺|மூலக் கடையைப் பார்",
  findStore:
    "Cari nama kedai atau tempat|Search by store or locality|搜索店名或地区|கடை அல்லது இடம் மூலம் தேடு",
  storesFound: "Kedai ditemui|Stores found|找到的店铺|கிடைத்த கடைகள்",
  retry: "Cuba lagi|Try again|重试|மீண்டும் முயலுங்கள்",

  googleLogin:
    "Log masuk dengan Google|Sign in with Google|使用 Google 登录|Google மூலம் உள்நுழைக",
  logout: "Log keluar|Sign out|退出登录|வெளியேறு",
  rehearsal:
    "Kod latihan tempatan|Local rehearsal code|本地演练访问码|உள்ளூர் ஒத்திகைக் குறியீடு",
  forbidden:
    "Akaun ini tiada akses penjual untuk kedai ini.|This account has no seller access to this shop.|此账号没有此店铺的卖家权限。|இந்தக் கணக்கிற்கு இந்தக் கடையின் விற்பனையாளர் அணுகல் இல்லை.",

  observations: "Rujukan kedai|Storefront sources|店铺来源|கடைத் தரவு ஆதாரங்கள்",
  viewSource:
    "Lihat sumber Lavaa|View Lavaa source|查看 Lavaa 来源|Lavaa ஆதாரத்தைப் பார்",
  sourceNotice:
    "Maklumat daripada halaman awam Lavaa. Penjual belum mengesahkannya di WakilKu.|Observed on Lavaa’s public storefront. Seller confirmation on WakilKu is pending.|资料来自 Lavaa 的公开店铺，商家尚未在 WakilKu 确认。|Lavaa-வின் பொதுக் கடைப் பக்கத்திலிருந்து பெறப்பட்ட தகவல். விற்பனையாளர் WakilKu-வில் இன்னும் உறுதிப்படுத்தவில்லை.",
  checked: "Disemak pada|Checked on|核对日期|சரிபார்த்த தேதி",
  sourceUnit: "Unit pada sumber|Unit as listed|来源所列单位|ஆதாரத்தில் உள்ள அலகு",

  contact: "Hubungi penjual|Contact seller|联系商家|விற்பனையாளரைத் தொடர்புகொள்",
  mediaCount: "Fail media|Media files|媒体文件数|ஊடகக் கோப்புகள்",
  replace:
    "Produk sedang diterbitkan. Tarik balik versi semasa sebelum menerbitkan draf baharu.|This listing is public. Withdraw the current version before publishing a changed draft.|商品已发布。请先核对并下架当前版本，再发布新草稿。|இந்தப் பொருள் வெளியிடப்பட்டுள்ளது. மாற்றிய வரைவை வெளியிடும் முன் தற்போதைய பதிப்பைத் திரும்பப் பெறுங்கள்.",

  existing:
    "Buka draf sedia ada|Open current draft|打开当前草稿|தற்போதைய வரைவைத் திற",
  backImport:
    "Kembali ke pautan kedai|Back to shop link|返回店铺链接|கடை இணைப்புக்குத் திரும்பு",

  workspace: "Ruang penjual|Seller workspace|卖家工作区|விற்பனையாளர் பகுதி",
  public: "Lihat kedai|View public shop|查看店铺|கடையைக் காண்க",
  code: "Kod pengendali|Operator code|操作员访问码|இயக்குநர் குறியீடு",
  login: "Buka ruang penjual|Open workspace|进入工作区|பணிப்பகுதியைத் திற",
  owner_session_required:
    "Masukkan kod daripada fail pengendali tempatan.|Enter the code from the local operator file.|请输入本地操作员文件中的访问码。|உள்ளூர் இயக்குநர் கோப்பிலுள்ள குறியீட்டை உள்ளிடுங்கள்.",
  invalid_operator_code:
    "Kod tidak sah atau telah tamat tempoh.|The operator code is incorrect or expired.|访问码不正确或已过期。|குறியீடு தவறு அல்லது காலாவதியாகிவிட்டது.",
  draft: "Draf peribadi|Private draft|私有草稿|தனிப்பட்ட வரைவு",
  name: "Nama produk|Product name|商品名称|பொருளின் பெயர்",
  description: "Penerangan|Description|商品描述|விளக்கம்",
  price: "Harga (RM)|Price (RM)|价格（RM）|விலை (RM)",
  save: "Simpan draf|Save private draft|保存草稿|வரைவைச் சேமி",
  saved: "Draf disimpan.|Private draft saved.|草稿已保存。|வரைவு சேமிக்கப்பட்டது.",
  reviewPublish:
    "Semak sebelum terbit|Review publication|核对发布内容|வெளியீட்டைச் சரிபார்",
  reviewWithdraw:
    "Semak sebelum tarik balik|Review withdrawal|核对下架内容|திரும்பப் பெறுவதைச் சரிபார்",
  confirmPublish:
    "Sahkan dan terbitkan|Confirm publication|确认发布|உறுதிசெய்து வெளியிடு",
  confirmWithdraw:
    "Sahkan penarikan balik|Confirm withdrawal|确认下架|திரும்பப் பெறுவதை உறுதிசெய்",
  published: "Diterbitkan|Published|已发布|வெளியிடப்பட்டது",
  unpublished: "Ditarik balik|Withdrawn|已下架|திரும்பப் பெறப்பட்டது",
  pending_review:
    "Menunggu semakan|Pending review|待核对|சரிபார்ப்புக்குக் காத்திருக்கிறது",
  revision: "Versi produk|Listing revision|商品版本|பொருள் பதிப்பு",
  draftRevision: "Versi draf|Draft revision|草稿版本|வரைவு பதிப்பு",
  expires:
    "Kelulusan tamat pada|Approval expires at|确认有效期至|ஒப்புதல் முடியும் நேரம்",
  details:
    "Semua butiran untuk disemak|All reviewed fields|全部核对字段|சரிபார்க்கும் அனைத்து விவரங்களும்",
  importTitle:
    "Mulakan dengan pautan kedai|Start with a shop link|从店铺链接开始|கடை இணைப்பிலிருந்து தொடங்குங்கள்",
  source: "Pautan kedai|Shop link|店铺链接|கடை இணைப்பு",
  import:
    "Sediakan draf daripada pautan|Create draft from link|从链接生成草稿|இணைப்பிலிருந்து வரைவை உருவாக்கு",
  unsupported_source:
    "Pautan ini belum disokong. Pilih “Buka draf sedia ada”.|This link is unsupported. Choose “Open current draft”.|暂不支持此链接，请选择“打开当前草稿”。|இந்த இணைப்பு ஆதரிக்கப்படவில்லை. “தற்போதைய வரைவைத் திற” என்பதைத் தேர்ந்தெடுங்கள்.",
  revision_conflict:
    "Draf telah berubah. Muat semula dan semak lagi.|The draft changed. Reload and review again.|草稿已更改，请刷新后重新核对。|வரைவு மாறிவிட்டது. மீண்டும் ஏற்றிச் சரிபாருங்கள்.",
  invalid_or_expired_approval:
    "Semak semula untuk mendapatkan kelulusan baharu.|Review again for a new approval.|请重新核对并确认。|புதிய ஒப்புதலுக்கு மீண்டும் சரிபாருங்கள்.",
  failure:
    "Permintaan gagal. Muat semula dan cuba lagi.|Request failed. Reload and try again.|请求失败，请刷新后重试。|கோரிக்கை தோல்வியடைந்தது. மீண்டும் ஏற்றி முயலுங்கள்.",
  money:
    "Masukkan harga dengan paling banyak dua tempat perpuluhan.|Enter a price with up to two decimal places.|价格最多保留两位小数。|விலையில் இரண்டு தசம இலக்கங்கள் வரை உள்ளிடுங்கள்.",
  loading: "Memuatkan…|Loading…|载入中…|ஏற்றுகிறது…",
  closed:
    "Kedai tidak tersedia.|Shop unavailable.|店铺暂不可用。|கடை கிடைக்கவில்லை.",
};
export function wording(locale, key) {
  if (key === "first_shop_release_required") key = "desk_first_release";
  return (copy[key] ?? copy.failure).split("|")[languages.indexOf(locale)];
}
export function pack(locale, p) {
  const amount =
    p.currency === "MYR"
      ? "RM" + (p.price_minor / 100).toFixed(2)
      : new Intl.NumberFormat(locale, {
          style: "currency",
          currency: p.currency,
        }).format(p.price_minor / 100);
  const n = p.quantity_per_unit;
  if (p.unit === "box") {
    const cookie = p.category === "food.bakery.cookies";
    return [
      amount + " sekotak (" + n + (cookie ? " keping)" : " unit)"),
      amount + " per box of " + n,
      "每盒 " + n + (cookie ? " 块，" : " 件，") + amount,
      n + (cookie ? " பிஸ்கட்டுகள் கொண்ட பெட்டி " : " பொருட்கள் கொண்ட பெட்டி ") + amount,
    ][languages.indexOf(locale)];
  }
  return amount + " / " + p.unit + " × " + n;
}
