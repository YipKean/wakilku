// WakilKu storefront icons. The adjacent label supplies the accessible name.
(() => {
  const paths = new Map(Object.entries({
    menu: 'M4 4h6q2 0 2 2 0-2 2-2h6v15h-6q-2 0-2 2 0-2-2-2H4z M12 6v14 M6.5 8h3 M15 8h2.5 M6.5 11h3',
    product: 'M3.5 7.5 12 3l8.5 4.5V17L12 21l-8.5-4z M4 7.5l8 4 8-4 M12 11.5V21 M8 5l8 4v3',
    offer: 'M3 4h9l9 9-8 8-10-10z M8 8h.01',
    pdf: 'M5 3h9l5 5v13H5z M14 3v6h5 M8 17q4-2 4-6 0 4 4 5-4-1-8 1z',
    file: 'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 16h6',
    image: 'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M15.5 8.5h.01',
    review: 'M3 4h18v12H9l-5 4v-4H3z M12 6.5l1 2 2.3.3-1.7 1.7.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.7 2.3-.3z',
    branch: 'M4 10h16l-2-6H6z M5 10v10h14V10 M9 20v-6h5v6 M9 5l-1 5 M15 5l1 5',
    booking: 'M4 6h16v14H4z M8 3v5 M16 3v5 M4 10h16 M8.5 15l2 2 4-4',
    link: 'M10 8l2-2a4.2 4.2 0 0 1 6 6l-2 2 M14 16l-2 2a4.2 4.2 0 0 1-6-6l2-2 M9 15l6-6',
    edit: 'M4 20l1-5L16 4l4 4L9 19z M13.5 6.5l4 4',
    publish: 'M3 9h5l11-5v15L8 14H3z M8 9v5 M5 14l2 6h3l-2-6 M22 9v5',
    telegram: 'M3 10l18-7-4 17-6-5-3 3v-5z M8 13l9-7-6 9',
    upload: 'M3 16v4h18v-4 M12 15V4 M7.5 8.5 12 4l4.5 4.5',
    location: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0z M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z',
    directions: 'M12 2l10 10-10 10L2 12z M8 15v-4h8 M13 8l3 3-3 3',
    external: 'M13 4h7v7 M20 4 10 14 M9 5H4v15h15v-5',
    shop: 'M3 9l2-5h14l2 5 M3 9q0 4 3 4 3 0 3-4 0 4 3 4 3 0 3-4 0 4 3 4 3 0 3-4 M5 13v7h14v-7 M10 20v-5h4v5',
    check: 'M4 12l5 5L20 6',
    arrow: 'M4 12h15 M13 6l6 6-6 6',
    video: 'M3 5h13v14H3z M16 10l5-3v10l-5-3'
  }));

  globalThis.ShopIcon = function ShopIcon(name) {
    const path = paths.get(name) ?? paths.get('link');
    return '<svg class="shop-icon" aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
  };
})();
