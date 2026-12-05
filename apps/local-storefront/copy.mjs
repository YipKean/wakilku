const languages = ["ms-MY", "en-MY", "zh-Hans-MY", "ta-MY"];
const copy = {
  sellerAssistant: "Pembantu penjual|Seller assistant|卖家助手|விற்பனையாளர் உதவியாளர்",
  orders: "Permintaan pesanan|Order requests|订购申请|ஆர்டர் கோரிக்கைகள்",
  emptyOrders: "Belum ada permintaan pesanan.|No order requests yet.|暂无订购申请。|இதுவரை ஆர்டர் கோரிக்கைகள் இல்லை.",
  orderQuantity: "Bilangan unit jualan|Quantity in sale units|订购数量（按销售单位）|விற்பனை அலகுகளின் எண்ணிக்கை",
  invalidQuantity: "Masukkan bilangan unit yang sah.|Enter a valid number of sale units.|请输入有效的订购数量。|சரியான விற்பனை அலகுகளின் எண்ணிக்கையை உள்ளிடுங்கள்.",
  reviewOrder: "Semak permintaan|Review order request|核对订购申请|ஆர்டர் கோரிக்கையைச் சரிபார்",
  sendOrder: "Hantar permintaan kepada penjual|Send order request|发送订购申请|ஆர்டர் கோரிக்கையை அனுப்பு",
  orderTotal: "Jumlah permintaan|Request total|申请总额|கோரிக்கை மொத்தம்",
  orderRequested: "Permintaan diterima · Menunggu penjual|Request received · Awaiting seller|申请已收到，待卖家处理|கோரிக்கை பெறப்பட்டது · விற்பனையாளர் பதிலுக்காகக் காத்திருக்கிறது",
  awaitSeller: "Penjual akan menyemak permintaan ini. Tiada bayaran dikenakan.|The seller will review your request. No payment is taken.|卖家将审核申请，本次不会扣款。|விற்பனையாளர் கோரிக்கையைப் பார்ப்பார். பணம் வசூலிக்கப்படாது.",
  editQuantity: "Ubah kuantiti|Change quantity|修改数量|எண்ணிக்கையை மாற்று",
  newOrder: "Buat permintaan baharu|Start another request|再次订购|புதிய கோரிக்கையைத் தொடங்கு",
  orderChanged: "Penyenaraian telah berubah. Semak butiran terkini.|The listing changed. Review its current details.|商品信息已变更，请重新核对。|பொருள் விவரங்கள் மாறியுள்ளன. புதிய விவரங்களைச் சரிபாருங்கள்.",
  orderSessionExpired: "Sesi telah tamat. Semak permintaan sekali lagi.|Your session expired. Review the request again.|会话已过期，请重新核对申请。|அமர்வு முடிந்தது. கோரிக்கையை மீண்டும் சரிபாருங்கள்.",
  orderReceiptUnavailable: "Resit belum dapat dimuatkan. Cuba muat semula.|Your receipt could not be loaded. Try refreshing.|暂时无法读取回执，请刷新重试。|ரசீதை ஏற்ற முடியவில்லை. மீண்டும் புதுப்பிக்கவும்.",
  orderRetry: "Penerimaan belum disahkan. Cuba hantar semula permintaan yang sama.|Receipt unconfirmed. Retry the same request.|尚未收到回执，请重试同一份申请。|கோரிக்கை பெறப்பட்டதா என உறுதியாகவில்லை. அதே கோரிக்கையை மீண்டும் அனுப்புங்கள்.",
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
  emulatorHelp:
    "Dalam emulator tempatan, pilih Ah Bakes Seller.|In the local emulator, choose Ah Bakes Seller.|请在本地模拟器中选择 Ah Bakes Seller。|உள்ளூர் எமுலேட்டரில் Ah Bakes Seller கணக்கைத் தேர்ந்தெடுக்கவும்.",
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
  sample:
    "Gunakan pautan Ah Bakes|Use the Ah Bakes link|使用 Ah Bakes 链接|Ah Bakes இணைப்பைப் பயன்படுத்து",
  sampleHelp:
    "Import ini menggunakan salinan halaman Ah Bakes.|This import uses a saved Ah Bakes page.|此导入使用已保存的 Ah Bakes 页面。|இந்த இறக்குமதி சேமித்த Ah Bakes பக்கத்தைப் பயன்படுத்துகிறது.",
  import:
    "Sediakan draf daripada pautan|Create draft from link|从链接生成草稿|இணைப்பிலிருந்து வரைவை உருவாக்கு",
  imported:
    "Draf disimpan daripada salinan Ah Bakes. Semak saiz pek dan ketersediaan yang dikekalkan.|Draft saved from the Ah Bakes snapshot. Check the retained pack size and availability.|已从 Ah Bakes 页面快照保存草稿。请核对沿用的包装规格和供货状态。|Ah Bakes பக்க நகலிலிருந்து வரைவு சேமிக்கப்பட்டது. ஏற்கெனவே உள்ள பொட்டல அளவையும் இருப்பையும் சரிபாருங்கள்.",
  import_held:
    "Import ditangguhkan. Cuba lagi nanti atau masukkan butiran dalam draf semasa.|Import paused. Try again later or enter the details in your current draft.|导入已暂停。可以稍后再试，也可以打开当前草稿手动填写。|இறக்குமதி இடைநிறுத்தப்பட்டது. பிறகு மீண்டும் முயலவும் அல்லது தற்போதைய வரைவில் விவரங்களை உள்ளிடவும்.",
  import_blocked:
    "Sumber ini disekat. Buka draf semasa dan masukkan butiran produk sendiri.|This source was blocked. Open your current draft to enter the product details yourself.|此来源已被拦截。请打开当前草稿，手动填写商品信息。|இந்த மூலம் தடுக்கப்பட்டது. தற்போதைய வரைவைத் திறந்து பொருளின் விவரங்களை உள்ளிடவும்.",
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
