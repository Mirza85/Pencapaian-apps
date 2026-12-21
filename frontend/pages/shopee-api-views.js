/* Pencapaian Zymuno — Tampilan Tab Data API Shopee (Returns, Ads, Live, Video) */
(function (Z) {
  'use strict';
  var h = Z.h, clear = Z.clear, f0 = Z.f0, f1 = Z.f1, f2 = Z.f2, rpFull = Z.rpFull, rpShort = Z.rpShort, pct = Z.pct, th = Z.th, tileEl = Z.tileEl, setTile = Z.setTile, stackBlock = Z.stackBlock, stackedChart = Z.stackedChart, legend = Z.legend;

  Z.renderShopeeDataView = function (ctx, res) {
    var pg = ctx.pg, r = ctx.r, state = ctx.state, fmtMonthYm = ctx.fmtMonthYm;
    r.cfgWrap.hidden = true;
    r.eqBox.hidden = false; r.minis.hidden = false; r.chPanel.hidden = false; r.tbPanel.hidden = false;
    var items = res.items || [];
    var campaigns = res.campaigns || [];
    var activeMonthLabel = fmtMonthYm(res.month || state.month || 'all');

    if (state.fn === 'returns') {
      function isItemRefund(it) {
        if (it.category === 'refund') return true;
        if (it.category === 'return') return false;
        var st = String(it.status || '').toUpperCase();
        return /^(ACCEPTED|REFUND_PAID|COMPLETED)$/.test(st) || (st === 'CLOSED' && Number(it.refund_amount || 0) > 0);
      }
      function itemNominal(it) {
        if (isItemRefund(it)) return Number(it.refund_amount || 0) || Number(it.order_amount || it.amount_before_discount || 0);
        return Number(it.order_amount || it.amount_before_discount || it.refund_amount || 0);
      }
      function itemShopeeUrl(it) {
        if (it.product_url) return it.product_url;
        if (it.item_id && it.shop_id) return 'https://shopee.co.id/product/' + encodeURIComponent(it.shop_id) + '/' + encodeURIComponent(it.item_id) + '/';
        return '';
      }

      var retOnly = items.filter(function (x) { return !isItemRefund(x); });
      var refOnly = items.filter(function (x) { return isItemRefund(x); });
      var retOnlyVal = retOnly.reduce(function (t, x) { return t + itemNominal(x); }, 0);
      var refOnlyVal = refOnly.reduce(function (t, x) { return t + itemNominal(x); }, 0);
      var retOnlyQty = retOnly.reduce(function (t, x) { return t + Number(x.qty || 1); }, 0);
      var refOnlyQty = refOnly.reduce(function (t, x) { return t + Number(x.qty || 1); }, 0);
      var failedDelivCnt = retOnly.filter(function (x) { return x.record_type === 'PENGIRIMAN_GAGAL' || String(x.status || '') === 'TO_RETURN'; }).length;

      var viewItems = state.retCat === 'refund' ? refOnly : (state.retCat === 'return' ? retOnly : items);
      var viewTot = viewItems.length;
      var viewVal = viewItems.reduce(function (t, x) { return t + itemNominal(x); }, 0);
      var viewQty = viewItems.reduce(function (t, x) { return t + Number(x.qty || 1); }, 0);
      var viewDisp = viewItems.filter(function (x) { return /JUDG|DISPUTE/i.test(x.status || ''); }).length;

      if (state.retCat === 'all') {
        setTile(pg, 'S1', 'Return (Belum Refund / Gagal Kirim)', f0(retOnly.length) + ' kasus', f0(retOnlyQty) + ' botol • Nilai: ' + rpShort(retOnlyVal));
        setTile(pg, 'S2', 'Refund (Dana Sudah Kembali)', f0(refOnly.length) + ' kasus', f0(refOnlyQty) + ' botol • Dana: ' + rpShort(refOnlyVal));
        setTile(pg, 'S3', 'Total Return & Refund', f0(items.length) + ' kasus', f0(retOnlyQty + refOnlyQty) + ' botol • Total: ' + rpShort(retOnlyVal + refOnlyVal));
      } else if (state.retCat === 'return') {
        setTile(pg, 'S1', 'Return Aktif / Gagal Kirim', f0(retOnly.length) + ' kasus', f0(retOnlyQty) + ' botol • Dispute: ' + f0(viewDisp));
        setTile(pg, 'S2', 'Nominal Return (Belum Refund)', rpShort(retOnlyVal), rpFull(retOnlyVal));
        setTile(pg, 'S3', 'Pengiriman Gagal (TO_RETURN)', f0(failedDelivCnt) + ' pesanan', 'Retur pengajuan aktif: ' + f0(retOnly.length - failedDelivCnt));
      } else {
        setTile(pg, 'S1', 'Total Kasus Refund', f0(refOnly.length) + ' kasus', f0(refOnlyQty) + ' botol dana kembali');
        setTile(pg, 'S2', 'Nominal Dana Refund', rpShort(refOnlyVal), rpFull(refOnlyVal));
        setTile(pg, 'S3', 'Rata-rata Refund / Kasus', rpShort(refOnly.length ? refOnlyVal / refOnly.length : 0), rpFull(refOnly.length ? refOnlyVal / refOnly.length : 0));
      }
      clear(r.minis);
      [
        ['Return Pengajuan (Belum Refund)', f0(Math.max(0, retOnly.length - failedDelivCnt)) + ' kasus'],
        ['Pengiriman Gagal (TO_RETURN)', f0(failedDelivCnt) + ' pesanan'],
        ['Refund Selesai (Dana Kembali)', f0(refOnly.length) + ' kasus'],
        ['Rata-rata Nilai / Kasus', rpFull(viewTot ? viewVal / viewTot : 0)]
      ].forEach(function (m) { r.minis.appendChild(h('div', null, h('dt', { text: m[0] }), h('dd', { text: m[1] }))); });

      // Alasan return & produk terbanyak (dengan ID Produk, SKU, dan Link Shopee)
      r.bkPanel.hidden = viewItems.length === 0;
      if (viewItems.length > 0) {
        var reasonMap = {}, prodMap = {};
        viewItems.forEach(function (it) {
          var val = itemNominal(it);
          var isRef = isItemRefund(it);
          var rsn = String(it.text_reason || it.reason || 'Lainnya').trim();
          if (!reasonMap[rsn]) reasonMap[rsn] = { name: rsn, cnt: 0, amt: 0 };
          reasonMap[rsn].cnt += 1; reasonMap[rsn].amt += val;
          var prod = String(it.product_name || '-').trim();
          if (prod && prod !== '-') {
            var pk = it.item_id ? (String(it.shop_id || '') + '|' + String(it.item_id)) : prod;
            if (!prodMap[pk]) {
              prodMap[pk] = {
                name: prod,
                item_id: String(it.item_id || ''),
                sku: String(it.model_sku || it.item_sku || ''),
                url: itemShopeeUrl(it),
                retCnt: 0, refCnt: 0, cnt: 0, qty: 0, amt: 0
              };
            }
            if (isRef) prodMap[pk].refCnt += 1; else prodMap[pk].retCnt += 1;
            prodMap[pk].cnt += 1;
            prodMap[pk].qty += Number(it.qty || 1);
            prodMap[pk].amt += val;
            if (!prodMap[pk].sku && (it.model_sku || it.item_sku)) prodMap[pk].sku = String(it.model_sku || it.item_sku);
          }
        });
        var rsnList = Object.keys(reasonMap).map(function (k) { return reasonMap[k]; }).sort(function (a, b) { return b.cnt - a.cnt || b.amt - a.amt; });
        var topRsn = rsnList.slice(0, 5);
        if (rsnList.length > 5) {
          var rest = rsnList.slice(5).reduce(function (a, x) { a.cnt += x.cnt; a.amt += x.amt; return a; }, { name: 'Alasan Lainnya', cnt: 0, amt: 0 });
          topRsn.push(rest);
        }
        var RSN_COLORS = ['var(--c-retur)', 'var(--c-iklan)', 'var(--c-platform)', 'var(--c-nonik)', 'var(--c-bersih)', 'var(--line-2)'];
        var topParts = topRsn.map(function (x, i) {
          return { name: x.name, value: x.cnt, text: f0(x.cnt) + ' kasus (' + rpShort(x.amt) + ')', sub: pct(viewTot ? x.cnt / viewTot : 0, 1), color: RSN_COLORS[i % RSN_COLORS.length] };
        });
        var prodList = Object.keys(prodMap).map(function (k) { return prodMap[k]; }).sort(function (a, b) { return b.cnt - a.cnt || b.qty - a.qty; }).slice(0, 8);
        var catTitle = state.retCat === 'refund' ? 'Refund' : (state.retCat === 'return' ? 'Return' : 'Return & Refund');
        var leftCard = h('div', { class: 'contrib' }, stackBlock('Alasan ' + catTitle + ' Terbanyak (' + activeMonthLabel + ')', topParts));
        var rightCard = h('div', { class: 'contrib' },
          h('p', { class: 'contrib-title', text: 'Produk Paling Sering Diretur (ID Produk / SKU & Link)' }),
          prodList.length
            ? h('table', { class: 'narrow' },
                h('thead', null, h('tr', null, ['Produk & ID / SKU', 'Ret', 'Ref', 'Botol', 'Nominal'].map(function (t) { return h('th', { text: t }); }))),
                h('tbody', null, prodList.map(function (p) {
                  var labelEl = p.url
                    ? h('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer', class: 'sp-link', text: p.name.slice(0, 42) })
                    : h('span', { text: p.name.slice(0, 42) });
                  var metaParts = [];
                  if (p.item_id) metaParts.push('ID: ' + p.item_id);
                  if (p.sku) metaParts.push('SKU: ' + p.sku);
                  return h('tr', null,
                    h('td', null, labelEl, metaParts.length ? h('span', { class: 'sp-sku-meta', text: metaParts.join(' • ') }) : null),
                    h('td', { text: f0(p.retCnt) }),
                    h('td', { text: f0(p.refCnt) }),
                    h('td', { text: f0(p.qty) }),
                    h('td', { text: rpShort(p.amt) })
                  );
                }))
              )
            : h('p', { class: 'p-sub', text: 'Detail nama produk belum tersedia di item ini.' })
        );
        r.bkHead.textContent = 'Alasan ' + catTitle + ' & Produk Terbanyak';
        r.bkSub.textContent = 'Penyebab & produk terbanyak pada periode ' + activeMonthLabel + ' (' + f0(viewTot) + ' kasus, ' + f0(viewQty) + ' botol).';
        clear(r.bkHost);
        r.bkHost.appendChild(leftCard);
        r.bkHost.appendChild(rightCard);
      }

      // Agregasi per hari
      var byDay = {}, dayList = [];
      viewItems.forEach(function (it) {
        var k = it.date || it.create_date || '2026-12-01';
        if (!byDay[k]) byDay[k] = { d: dayList.length + 1, date: k, cnt: 0, retVal: 0, refVal: 0, val: 0 };
        var nom = itemNominal(it);
        byDay[k].cnt += 1;
        byDay[k].val += nom;
        if (isItemRefund(it)) byDay[k].refVal += nom; else byDay[k].retVal += nom;
        if (dayList.indexOf(byDay[k]) < 0) dayList.push(byDay[k]);
      });
      dayList.sort(function (a, b) { return a.date.localeCompare(b.date); });
      dayList.forEach(function (x, idx) { x.d = idx + 1; });
      var dMap = {}, retByDay = {};
      dayList.forEach(function (x) {
        dMap[x.d] = x;
        retByDay[x.d] = state.retCat === 'all' ? [x.retVal, x.refVal] : [x.val];
      });
      var maxV = Math.max.apply(null, dayList.map(function (x) { return x.val; }).concat([10000]));
      r.chHead.textContent = 'Grafik Return & Refund Harian';
      r.chSub.textContent = 'Nilai harian Return (belum refund / gagal kirim) vs Refund — ' + activeMonthLabel + ' (' + viewItems.length + ' kasus).';
      var chSeries = state.retCat === 'all'
        ? [{ color: 'var(--c-iklan)', label: 'Return (Belum Refund/Gagal)' }, { color: 'var(--c-retur)', label: 'Refund (Dana Kembali)' }]
        : [{ color: state.retCat === 'refund' ? 'var(--c-retur)' : 'var(--c-iklan)', label: state.retCat === 'refund' ? 'Nilai Refund' : 'Nilai Return' }];
      legend(r.chLeg, chSeries);
      pg.redraws = [function () {
        if (!dayList.length) { clear(r.chHost).textContent = 'Belum ada transaksi di kategori ini pada periode terpilih.'; return; }
        stackedChart(r.chHost, {
          n: Math.max(dayList.length, 1), last: dayList.length, max: maxV, height: 220, fmtTick: rpShort, aria: 'Nilai Return dan Refund harian',
          byDay: retByDay,
          series: chSeries,
          has: function (d) { return !!dMap[d]; },
          tip: function (d) {
            var x = dMap[d]; if (!x) return null;
            var tipRows = state.retCat === 'all'
              ? [{ color: 'var(--c-iklan)', label: 'Return (Belum Refund)', value: rpFull(x.retVal) }, { color: 'var(--c-retur)', label: 'Refund (Dana Kembali)', value: rpFull(x.refVal) }]
              : [{ color: chSeries[0].color, label: chSeries[0].label, value: rpFull(x.val) }];
            return { title: x.date, rows: tipRows, foot: [{ label: 'Jumlah kasus', value: f0(x.cnt) }] };
          }
        });
      }];
      pg.draw();

      r.tbHead.textContent = 'Daftar Return & Refund Shopee';
      r.tbSub.textContent = 'Menampilkan ' + viewItems.length + ' kasus (' + activeMonthLabel + ') • Dipisahkan antara Return (dana belum kembali / gagal kirim) dan Refund.';
      var tbody = h('tbody', null, viewItems.map(function (it) {
        var isRef = isItemRefund(it);
        var rsnTxt = it.text_reason && it.text_reason !== it.reason ? (it.text_reason + ' (' + it.reason + ')') : (it.text_reason || it.reason || '–');
        var stTxt = it.status || '–';
        if (it.return_solution) stTxt += ' • ' + it.return_solution;
        var pUrl = itemShopeeUrl(it);
        var prodCell = pUrl
          ? h('a', { href: pUrl, target: '_blank', rel: 'noopener noreferrer', class: 'sp-link', text: (it.product_name || '–').slice(0, 38) })
          : h('span', { text: (it.product_name || '–').slice(0, 38) });
        var skuLine = [];
        if (it.item_id) skuLine.push('ID:' + it.item_id);
        if (it.model_sku || it.item_sku) skuLine.push('SKU:' + (it.model_sku || it.item_sku));
        var catBadge = h('span', {
          class: 'sp-cat-tag ' + (isRef ? 'sp-cat-ref' : 'sp-cat-ret'),
          text: isRef ? 'Refund' : (it.record_type === 'PENGIRIMAN_GAGAL' ? 'Return • Gagal Kirim' : 'Return')
        });
        return h('tr', null,
          h('td', { text: it.date || it.create_date || '–' }),
          h('td', { text: it.shop_name || ('Shop #' + it.shop_id) }),
          h('td', null, catBadge),
          h('td', { text: it.return_sn || '–' }),
          h('td', { text: it.order_sn || '–' }),
          h('td', null, prodCell, skuLine.length ? h('span', { class: 'sp-sku-meta', text: skuLine.join(' • ') }) : null),
          h('td', { text: f0(it.qty || 1) + ' btl' }),
          h('td', { text: rsnTxt }),
          h('td', { text: stTxt }),
          h('td', { text: rpFull(itemNominal(it)) })
        );
      }));
      clear(r.tbHost).appendChild(h('table', { class: 'wide' },
        h('thead', null, h('tr', null, ['Tanggal', 'Toko', 'Kategori', 'No. Return', 'No. Pesanan', 'Produk & SKU', 'Botol', 'Alasan', 'Status & Solusi', 'Nominal'].map(function (t) { return h('th', { text: t }); }))),
        tbody
      ));
    } else if (state.fn === 'orders') {
      var sOrd = items.reduce(function (t, x) { return t + Number(x.seller_orders || 0); }, 0);
      var fOrd = items.reduce(function (t, x) { return t + Number(x.fbs_orders || 0); }, 0);
      var sQty = items.reduce(function (t, x) { return t + Number(x.seller_qty || 0); }, 0);
      var fQty = items.reduce(function (t, x) { return t + Number(x.fbs_qty || 0); }, 0);
      var sOmz = items.reduce(function (t, x) { return t + Number(x.seller_omzet || 0); }, 0);
      var fOmz = items.reduce(function (t, x) { return t + Number(x.fbs_omzet || 0); }, 0);
      var cancOrd = items.reduce(function (t, x) { return t + Number(x.cancelled_orders || 0); }, 0);
      var unpaidOrd = items.reduce(function (t, x) { return t + Number(x.unpaid_orders || 0); }, 0);
      var totOrd = sOrd + fOrd;
      var totQty = sQty + fQty;
      var totOmz = sOmz + fOmz;
      var sOrdPct = totOrd > 0 ? sOrd / totOrd : 0;
      var fOrdPct = totOrd > 0 ? fOrd / totOrd : 0;
      var sOmzPct = totOmz > 0 ? sOmz / totOmz : 0;
      var fOmzPct = totOmz > 0 ? fOmz / totOmz : 0;

      setTile(pg, 'S1', 'Gudang Sendiri (Penjual)', f0(sOrd) + ' pesanan (' + pct(sOrdPct, 1) + ')', f0(sQty) + ' botol • Omzet: ' + rpShort(sOmz) + ' (' + pct(sOmzPct, 1) + ')');
      setTile(pg, 'S2', 'Gudang Shopee (FBS)', f0(fOrd) + ' pesanan (' + pct(fOrdPct, 1) + ')', f0(fQty) + ' botol • Omzet: ' + rpShort(fOmz) + ' (' + pct(fOmzPct, 1) + ')');
      setTile(pg, 'S3', 'Total Pesanan Valid', f0(totOrd) + ' pesanan', f0(totQty) + ' botol • Omzet: ' + rpShort(totOmz));
      clear(r.minis);
      [
        ['Rasio Order (Kita / FBS)', pct(sOrdPct, 1) + ' / ' + pct(fOrdPct, 1)],
        ['Rasio Omzet (Kita / FBS)', pct(sOmzPct, 1) + ' / ' + pct(fOmzPct, 1)],
        ['Rata-rata Nilai / Order', rpFull(totOrd > 0 ? totOmz / totOrd : 0)],
        ['Batal / Belum Bayar', f0(cancOrd) + ' batal • ' + f0(unpaidOrd) + ' unpaid']
      ].forEach(function (m) { r.minis.appendChild(h('div', null, h('dt', { text: m[0] }), h('dd', { text: m[1] }))); });

      r.bkPanel.hidden = items.length === 0;
      if (items.length > 0) {
        var shopMap = {}, prodMap = {};
        items.forEach(function (it) {
          var sid = String(it.shop_id || it.shop_name || 'Shopee');
          if (!shopMap[sid]) shopMap[sid] = { name: it.shop_name || ('Shop #' + sid), sOrd: 0, fOrd: 0, sOmz: 0, fOmz: 0 };
          shopMap[sid].sOrd += Number(it.seller_orders || 0);
          shopMap[sid].fOrd += Number(it.fbs_orders || 0);
          shopMap[sid].sOmz += Number(it.seller_omzet || 0);
          shopMap[sid].fOmz += Number(it.fbs_omzet || 0);

          var skus = Array.isArray(it.sku_json) ? it.sku_json : [];
          skus.forEach(function (sk) {
            var pk = String(sk.item_id || '') + '|' + String(sk.sku || sk.product_name || '');
            if (!prodMap[pk]) prodMap[pk] = { name: sk.product_name || '-', sku: sk.sku || '', sOrd: 0, fOrd: 0, sQty: 0, fQty: 0, omz: 0 };
            prodMap[pk].sOrd += Number(sk.seller_orders || 0);
            prodMap[pk].fOrd += Number(sk.fbs_orders || 0);
            prodMap[pk].sQty += Number(sk.seller_qty || 0);
            prodMap[pk].fQty += Number(sk.fbs_qty || 0);
            prodMap[pk].omz += Number(sk.seller_omzet || 0) + Number(sk.fbs_omzet || 0);
          });
        });
        var shopParts = Object.keys(shopMap).map(function (k, idx) {
          var sh = shopMap[k];
          var shTot = sh.sOrd + sh.fOrd;
          var shFbsPct = shTot > 0 ? sh.fOrd / shTot : 0;
          var shSelPct = shTot > 0 ? sh.sOrd / shTot : 0;
          var COLORS = ['var(--c-mp)', 'var(--c-bersih)', 'var(--c-platform)', 'var(--c-iklan)'];
          return {
            name: sh.name,
            value: shTot,
            text: f0(shTot) + ' ord (' + pct(totOrd > 0 ? shTot / totOrd : 0, 1) + ')',
            sub: 'Kita ' + pct(shSelPct, 1) + ' (' + f0(sh.sOrd) + ') • FBS ' + pct(shFbsPct, 1) + ' (' + f0(sh.fOrd) + ')',
            color: COLORS[idx % COLORS.length]
          };
        }).sort(function (a, b) { return b.value - a.value; });

        var prodList = Object.keys(prodMap).map(function (k) { return prodMap[k]; }).sort(function (a, b) { return (b.sOrd + b.fOrd) - (a.sOrd + a.fOrd); }).slice(0, 10);
        r.bkHead.textContent = 'Kontribusi per Toko & Produk (Gudang Kita vs FBS)';
        r.bkSub.textContent = 'Perbandingan porsi fulfillment gudang penjual vs Gudang Shopee pada ' + activeMonthLabel + '.';
        clear(r.bkHost);
        r.bkHost.appendChild(h('div', { class: 'contrib' }, stackBlock('Porsi Pesanan & FBS per Toko', shopParts)));
        r.bkHost.appendChild(h('div', { class: 'contrib' },
          h('p', { class: 'contrib-title', text: 'Top Produk: Gudang Kita vs FBS (' + prodList.length + ')' }),
          prodList.length
            ? h('table', { class: 'narrow' },
                h('thead', null, h('tr', null, ['Produk & SKU', 'Gudang Kita', 'FBS Shopee', 'Botol', 'Omzet'].map(function (t) { return h('th', { text: t }); }))),
                h('tbody', null, prodList.map(function (p) {
                  var pTot = p.sOrd + p.fOrd;
                  return h('tr', null,
                    h('td', null, h('span', { text: p.name.slice(0, 34) }), p.sku ? h('span', { class: 'sp-sku-meta', text: 'SKU: ' + p.sku }) : null),
                    h('td', { text: f0(p.sOrd) + ' (' + pct(pTot > 0 ? p.sOrd / pTot : 0, 0) + ')' }),
                    h('td', { text: f0(p.fOrd) + ' (' + pct(pTot > 0 ? p.fOrd / pTot : 0, 0) + ')' }),
                    h('td', { text: f0(p.sQty + p.fQty) }),
                    h('td', { text: rpShort(p.omz) })
                  );
                }))
              )
            : h('p', { class: 'p-sub', text: 'Detail SKU muncul setelah sinkronisasi pesanan.' })
        ));
      }

      // Agregasi grafik harian (gabung seluruh toko per tanggal)
      var oByDay = {}, oDayList = [];
      items.forEach(function (it) {
        var dt = it.date || '2026-12-01';
        if (!oByDay[dt]) {
          oByDay[dt] = { date: dt, sOrd: 0, fOrd: 0, sOmz: 0, fOmz: 0, totOrd: 0 };
          oDayList.push(oByDay[dt]);
        }
        oByDay[dt].sOrd += Number(it.seller_orders || 0);
        oByDay[dt].fOrd += Number(it.fbs_orders || 0);
        oByDay[dt].sOmz += Number(it.seller_omzet || 0);
        oByDay[dt].fOmz += Number(it.fbs_omzet || 0);
        oByDay[dt].totOrd += Number(it.seller_orders || 0) + Number(it.fbs_orders || 0);
      });
      oDayList.sort(function (a, b) { return a.date.localeCompare(b.date); });
      var oMap = {}, oSeriesByDay = {};
      oDayList.forEach(function (x, i) {
        x._d = i + 1;
        oMap[x._d] = x;
        oSeriesByDay[x._d] = [x.sOrd, x.fOrd];
      });
      var maxOrdDay = Math.max.apply(null, oDayList.map(function (x) { return x.totOrd; }).concat([10]));
      r.chHead.textContent = 'Grafik Harian Pesanan: Gudang Sendiri vs FBS';
      r.chSub.textContent = 'Jumlah pesanan harian valid dari gudang penjual vs Gudang Shopee (' + activeMonthLabel + ').';
      var oSeries = [
        { color: 'var(--c-mp)', label: 'Gudang Sendiri (Penjual)' },
        { color: 'var(--c-bersih)', label: 'Gudang Shopee (FBS)' }
      ];
      legend(r.chLeg, oSeries);
      pg.redraws = [function () {
        if (!oDayList.length) { clear(r.chHost).textContent = 'Belum ada arsip pesanan harian di periode ini.'; return; }
        stackedChart(r.chHost, {
          n: oDayList.length, last: oDayList.length, max: maxOrdDay, height: 220, fmtTick: f0, aria: 'Pesanan harian Gudang Sendiri vs FBS',
          byDay: oSeriesByDay,
          series: oSeries,
          has: function (d) { return !!oMap[d]; },
          tip: function (d) {
            var x = oMap[d]; if (!x) return null;
            var sp = x.totOrd > 0 ? x.sOrd / x.totOrd : 0;
            var fp = x.totOrd > 0 ? x.fOrd / x.totOrd : 0;
            return {
              title: x.date,
              rows: [
                { color: 'var(--c-mp)', label: 'Gudang Kita (' + pct(sp, 1) + ')', value: f0(x.sOrd) + ' ord • ' + rpShort(x.sOmz) },
                { color: 'var(--c-bersih)', label: 'Gudang Shopee FBS (' + pct(fp, 1) + ')', value: f0(x.fOrd) + ' ord • ' + rpShort(x.fOmz) }
              ],
              foot: [{ label: 'Total Valid', value: f0(x.totOrd) + ' ord • ' + rpFull(x.sOmz + x.fOmz) }]
            };
          }
        });
      }];
      pg.draw();

      r.tbHead.textContent = 'Rekap Harian Pesanan Gudang vs FBS';
      r.tbSub.textContent = 'Menampilkan ' + items.length + ' baris arsip harian (' + activeMonthLabel + ') • Tersimpan di Cloudflare KV & Google Sheet.';
      var otBody = h('tbody', null, items.map(function (it) {
        var so = Number(it.seller_orders || 0), fo = Number(it.fbs_orders || 0), to = so + fo;
        return h('tr', null,
          h('td', { text: it.date || '–' }),
          h('td', { text: it.shop_name || ('Shop #' + it.shop_id) }),
          h('td', { text: f0(to) }),
          h('td', { text: f0(so) + ' (' + pct(to > 0 ? so / to : 0, 1) + ')' }),
          h('td', { text: rpShort(it.seller_omzet || 0) }),
          h('td', { text: f0(fo) + ' (' + pct(to > 0 ? fo / to : 0, 1) + ')' }),
          h('td', { text: rpShort(it.fbs_omzet || 0) }),
          h('td', { text: f0(it.seller_qty || 0) + ' / ' + f0(it.fbs_qty || 0) }),
          h('td', { text: f0(it.cancelled_orders || 0) + ' / ' + f0(it.unpaid_orders || 0) })
        );
      }));
      clear(r.tbHost).appendChild(h('table', { class: 'wide' },
        h('thead', null, h('tr', null, ['Tanggal', 'Toko', 'Total Ord', 'Gudang Kita', 'Omzet Kita', 'FBS Shopee', 'Omzet FBS', 'Botol (Kita/FBS)', 'Batal / Unpaid'].map(function (t) { return h('th', { text: t }); }))),
        otBody
      ));
    } else if (state.fn === 'ads') {
      var bTotal = items.reduce(function (t, x) { return t + Number(x.expense || 0); }, 0);
      var oTotal = items.reduce(function (t, x) { return t + Number(x.broad_gmv || 0); }, 0);
      var impTot = items.reduce(function (t, x) { return t + Number(x.impression || x.impressions || 0); }, 0);
      var clkTot = items.reduce(function (t, x) { return t + Number(x.clicks || 0); }, 0);
      var ordTot = items.reduce(function (t, x) { return t + Number(x.orders || 0); }, 0);
      var gmvMaxExp = items.reduce(function (t, x) { return t + Number(x.gmv_max_expense || 0); }, 0);
      var gmvMaxGmv = items.reduce(function (t, x) { return t + Number(x.gmv_max_gmv || 0); }, 0);
      var mSearchExp = items.reduce(function (t, x) { return t + Number(x.manual_search_expense || 0); }, 0);
      var mSearchGmv = items.reduce(function (t, x) { return t + Number(x.manual_search_gmv || 0); }, 0);
      var mDiscExp = items.reduce(function (t, x) { return t + Number(x.manual_discovery_expense || 0); }, 0);
      var mDiscGmv = items.reduce(function (t, x) { return t + Number(x.manual_discovery_gmv || 0); }, 0);
      var mAllExp = items.reduce(function (t, x) { return t + Number(x.manual_all_expense || 0); }, 0);
      var mAllGmv = items.reduce(function (t, x) { return t + Number(x.manual_all_gmv || 0); }, 0);
      var shopOtherExp = items.reduce(function (t, x) { return t + Number(x.shop_other_expense || 0); }, 0);
      var shopOtherGmv = items.reduce(function (t, x) { return t + Number(x.shop_other_gmv || 0); }, 0);

      var roasAll = bTotal > 0 ? oTotal / bTotal : 0;
      var ctrAll = impTot > 0 ? (clkTot / impTot) * 100 : 0;
      var cacVal = oTotal > 0 ? bTotal / oTotal : null;
      setTile(pg, 'S1', 'Biaya Iklan Shopee', rpShort(bTotal), rpFull(bTotal));
      setTile(pg, 'S2', 'Omzet Iklan (Broad GMV)', rpShort(oTotal), rpFull(oTotal));
      setTile(pg, 'S3', 'ACOS / ROAS Iklan', pct(cacVal), 'ROAS: ' + (bTotal > 0 ? f2(roasAll) + 'x' : '–'));
      clear(r.minis);
      [
        ['Impresi Iklan', f0(impTot)],
        ['Total Klik', f0(clkTot)],
        ['CTR Rata-rata', f2(ctrAll) + '%'],
        ['Pesanan dari Iklan', f0(ordTot)]
      ].forEach(function (m) { r.minis.appendChild(h('div', null, h('dt', { text: m[0] }), h('dd', { text: m[1] }))); });

      // Breakdown per Jenis Iklan + Kampanye dengan Biaya Terbesar
      var typeRows = [
        { name: 'Produk — Otomatis / GMV Max', exp: gmvMaxExp, gmv: gmvMaxGmv, color: 'var(--c-bersih)' },
        { name: 'Produk — Manual Search', exp: mSearchExp, gmv: mSearchGmv, color: 'var(--c-mp)' },
        { name: 'Produk — Manual Discovery', exp: mDiscExp, gmv: mDiscGmv, color: 'var(--c-platform)' },
        { name: 'Produk — Manual Gabungan', exp: mAllExp, gmv: mAllGmv, color: 'var(--c-iklan)' },
        { name: 'Iklan Toko / CPC Lainnya', exp: shopOtherExp, gmv: shopOtherGmv, color: 'var(--c-nonik)' }
      ].filter(function (x) { return x.exp > 0 || x.gmv > 0; });
      r.bkPanel.hidden = items.length === 0;
      if (items.length > 0) {
        var adParts = (typeRows.length ? typeRows : [{ name: 'Total Iklan CPC', exp: bTotal, gmv: oTotal, color: 'var(--c-iklan)' }]).map(function (t) {
          var roas = t.exp > 0 ? (t.gmv / t.exp) : 0;
          return {
            name: t.name,
            value: t.exp,
            text: rpShort(t.exp) + ' (' + pct(bTotal > 0 ? t.exp / bTotal : 0, 1) + ')',
            sub: 'ROAS ' + f2(roas) + 'x',
            color: t.color
          };
        });
        var catNameMap = { gmv_max: 'GMV Max', manual_search: 'Manual Search', manual_discovery: 'Discovery', manual_all: 'Manual All' };
        var topCamps = campaigns.slice(0, 8);
        r.bkHead.textContent = 'Breakdown per Jenis Iklan & Top Kampanye';
        r.bkSub.textContent = 'Komposisi GMV Max, Manual Search, Discovery, Iklan Toko/Lainnya, dan performa kampanye produk (' + activeMonthLabel + ').';
        clear(r.bkHost);
        r.bkHost.appendChild(h('div', { class: 'contrib' }, stackBlock('Komposisi Biaya & ROAS per Jenis Iklan', adParts)));
        r.bkHost.appendChild(h('div', { class: 'contrib' },
          h('p', { class: 'contrib-title', text: 'Biaya Kampanye Terbesar (' + topCamps.length + ')' }),
          topCamps.length
            ? h('table', { class: 'narrow' },
                h('thead', null, h('tr', null, ['Kampanye', 'Jenis', 'Biaya', 'Omzet', 'ROAS', 'Ord'].map(function (t) { return h('th', { text: t }); }))),
                h('tbody', null, topCamps.map(function (c) {
                  var cRoas = c.expense > 0 ? c.broad_gmv / c.expense : 0;
                  return h('tr', null,
                    h('td', { text: String(c.ad_name || c.campaign_id).slice(0, 32) }),
                    h('td', { text: catNameMap[c.category] || c.category || '–' }),
                    h('td', { text: rpShort(c.expense || 0) }),
                    h('td', { text: rpShort(c.broad_gmv || 0) }),
                    h('td', { text: f2(cRoas) + 'x' }),
                    h('td', { text: f0(c.orders || 0) })
                  );
                }))
              )
            : h('p', { class: 'p-sub', text: 'Klik "Sync Shopee" untuk menarik detail kampanye per jenis iklan.' })
        ));
      }

      // One column per calendar day, even when multiple shops are selected.
      var byDate = new Map();
      items.forEach(function (row) {
        var d = String(row.date);
        var point = byDate.get(d) || {date:d, shop_name:row.shop_name};
        if (byDate.has(d)) point.shop_name = 'Gabungan toko';
        ['expense','broad_gmv','gmv_max_expense','manual_search_expense',
         'manual_discovery_expense','manual_all_expense','shop_other_expense'].forEach(function (field) {
          point[field] = (point[field] || 0) + Number(row[field] || 0);
        });
        byDate.set(d,point);
      });
      var dList = Array.from(byDate.values()).sort(function (a,b) {return a.date.localeCompare(b.date);});
      var aMap = {}, aByDay = {};
      dList.forEach(function (x, i) {
        x._d = i + 1;
        aMap[x._d] = x;
        aByDay[x._d] = [
          Number(x.gmv_max_expense || 0),
          Number(x.manual_search_expense || 0),
          Number(x.manual_discovery_expense || 0) + Number(x.manual_all_expense || 0),
          Number(x.shop_other_expense || 0)
        ];
        var sumStack = aByDay[x._d][0] + aByDay[x._d][1] + aByDay[x._d][2] + aByDay[x._d][3];
        if (sumStack <= 0 && Number(x.expense || 0) > 0) aByDay[x._d][3] = Number(x.expense || 0);
      });
      var maxA = Math.max.apply(null, dList.map(function (x) { return Number(x.expense || 0); }).concat([10000]));
      r.chHead.textContent = 'Grafik Harian Biaya Iklan per Jenis';
      r.chSub.textContent = 'Perbandingan biaya GMV Max, Manual Search, Discovery/Gabungan, dan Iklan Toko (' + activeMonthLabel + ').';
      legend(r.chLeg, [
        { color: 'var(--c-bersih)', label: 'GMV Max / Auto' },
        { color: 'var(--c-mp)', label: 'Manual Search' },
        { color: 'var(--c-platform)', label: 'Discovery / Gabungan' },
        { color: 'var(--c-nonik)', label: 'Toko / Lainnya' }
      ]);
      pg.redraws = [function () {
        if (!dList.length) { clear(r.chHost).textContent = 'Belum ada data harian iklan Shopee.'; return; }
        stackedChart(r.chHost, {
          n: dList.length, last: dList.length, max: maxA, height: 220, fmtTick: rpShort, aria: 'Biaya iklan per jenis harian',
          byDay: aByDay,
          series: [
            { color: 'var(--c-bersih)', label: 'GMV Max' },
            { color: 'var(--c-mp)', label: 'Manual Search' },
            { color: 'var(--c-platform)', label: 'Discovery/All' },
            { color: 'var(--c-nonik)', label: 'Toko/Lainnya' }
          ],
          has: function (d) { return !!aMap[d]; },
          tip: function (d) {
            var x = aMap[d]; if (!x) return null;
            return {
              title: x.date + ' • ' + (x.shop_name || 'Shopee'),
              rows: [
                { color: 'var(--c-bersih)', label: 'GMV Max', value: rpFull(x.gmv_max_expense || 0) },
                { color: 'var(--c-mp)', label: 'Manual Search', value: rpFull(x.manual_search_expense || 0) },
                { color: 'var(--c-platform)', label: 'Discovery/All', value: rpFull((x.manual_discovery_expense || 0) + (x.manual_all_expense || 0)) },
                { color: 'var(--c-nonik)', label: 'Toko/Lainnya', value: rpFull(x.shop_other_expense || 0) }
              ],
              foot: [{ label: 'Total Biaya', value: rpFull(x.expense || 0) }, { label: 'Omzet Iklan', value: rpFull(x.broad_gmv || 0) }]
            };
          }
        });
      }];
      pg.draw();

      r.tbHead.textContent = 'Rincian Harian Iklan Shopee';
      r.tbSub.textContent = 'Menampilkan ' + items.length + ' baris harian (' + activeMonthLabel + ').';
      var atBody = h('tbody', null, items.map(function (it) {
        var roas = it.expense > 0 ? (it.broad_gmv / it.expense) : 0;
        return h('tr', null,
          h('td', { text: it.date || '–' }),
          h('td', { text: it.shop_name || 'Shopee' }),
          h('td', { text: rpShort(it.gmv_max_expense || 0) }),
          h('td', { text: rpShort(it.manual_search_expense || 0) }),
          h('td', { text: rpShort((it.manual_discovery_expense || 0) + (it.manual_all_expense || 0)) }),
          h('td', { text: rpShort(it.shop_other_expense || 0) }),
          h('td', { text: rpFull(it.expense || 0) }),
          h('td', { text: rpFull(it.broad_gmv || 0) }),
          h('td', { text: f0(it.clicks || 0) + ' / ' + f0(it.orders || 0) }),
          h('td', { text: f2(roas) + 'x' })
        );
      }));
      clear(r.tbHost).appendChild(h('table', { class: 'wide' },
        h('thead', null, h('tr', null, ['Tanggal', 'Toko', 'GMV Max', 'Manual Search', 'Discovery/All', 'Toko/Lain', 'Total Biaya', 'Omzet Iklan', 'Klik / Ord', 'ROAS'].map(function (t) { return h('th', { text: t }); }))),
        atBody
      ));
    } else if (state.fn === 'video') {
      r.bkPanel.hidden = true;
      var vCnt = items.length;
      var vViews = items.reduce(function (t, x) { return t + Number(x.views || 0); }, 0);
      var vWatchSum = items.reduce(function (t, x) { return t + Number(x.avg_watch_sec || 0); }, 0);
      var vLikes = items.reduce(function (t, x) { return t + Number(x.likes || 0); }, 0);
      var vCom = items.reduce(function (t, x) { return t + Number(x.comments || 0); }, 0);
      var vShares = items.reduce(function (t, x) { return t + Number(x.shares || 0); }, 0);
      var vClk = items.reduce(function (t, x) { return t + Number(x.product_clicks || 0); }, 0);
      var vOrd = items.reduce(function (t, x) { return t + Number(x.orders || 0); }, 0);
      var vGmv = items.reduce(function (t, x) { return t + Number(x.gmv || 0); }, 0);
      var vEngRate = vViews > 0 ? (vLikes + vCom + vShares) / vViews : 0;

      setTile(pg, 'S1', 'Total Shopee Video', f0(vCnt) + ' video', 'Total ditonton: ' + f0(vViews) + 'x');
      setTile(pg, 'S2', 'Penjualan Shopee Video', rpShort(vGmv), rpFull(vGmv));
      setTile(pg, 'S3', 'Pesanan & Klik Produk', f0(vOrd) + ' pesanan', f0(vClk) + ' klik produk • Avg tonton ' + f1(vCnt ? vWatchSum / vCnt : 0) + ' dtk');
      clear(r.minis);
      [
        ['Total Penayangan', f0(vViews)],
        ['Klik Produk', f0(vClk)],
        ['Likes / Komen / Share', f0(vLikes) + ' / ' + f0(vCom) + ' / ' + f0(vShares)],
        ['Engagement Rate', pct(vEngRate, 2)]
      ].forEach(function (m) { r.minis.appendChild(h('div', null, h('dt', { text: m[0] }), h('dd', { text: m[1] }))); });

      var vList = items.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      var vMap = {}, vByDay = {}; vList.forEach(function (x, i) { x._d = i + 1; vMap[x._d] = x; vByDay[x._d] = [x.gmv || 0]; });
      var maxVid = Math.max.apply(null, vList.map(function (x) { return x.gmv || 0; }).concat([10000]));
      r.chHead.textContent = 'Grafik Penjualan Shopee Video';
      r.chSub.textContent = 'GMV per video Shopee (' + activeMonthLabel + ', ' + vCnt + ' video).';
      legend(r.chLeg, [{ color: 'var(--c-bersih)', label: 'GMV Video' }]);
      pg.redraws = [function () {
        if (!vList.length) { clear(r.chHost).textContent = 'Belum ada data Shopee Video di periode ini. Upload ekspor Seller Centre di panel atas.'; return; }
        stackedChart(r.chHost, {
          n: vList.length, last: vList.length, max: maxVid, height: 220, fmtTick: rpShort, aria: 'GMV Shopee Video',
          byDay: vByDay,
          series: [{ color: 'var(--c-bersih)', label: 'GMV Video' }],
          has: function (d) { return !!vMap[d]; },
          tip: function (d) { var x = vMap[d]; if (!x) return null; return { title: x.date + ' • ' + x.title, rows: [{ color: 'var(--c-bersih)', label: 'GMV Video', value: rpFull(x.gmv) }], foot: [{ label: 'Ditonton', value: f0(x.views) }, { label: 'Klik Produk', value: f0(x.product_clicks) }, { label: 'Pesanan', value: f0(x.orders) }] }; }
        });
      }];
      pg.draw();

      r.tbHead.textContent = 'Daftar Konten Shopee Video';
      r.tbSub.textContent = 'Menampilkan views, watch time, engagement, klik produk, pesanan, dan GMV (' + activeMonthLabel + ').';
      var vtBody = h('tbody', null, items.map(function (it) {
        return h('tr', null,
          h('td', { text: it.date || '–' }),
          h('td', { text: it.shop_name || 'Shopee' }),
          h('td', { text: it.video_id || '–' }),
          h('td', { text: String(it.title || '–').slice(0, 38) }),
          h('td', { text: f0(it.views || 0) }),
          h('td', { text: f1(it.avg_watch_sec || 0) + 's' }),
          h('td', { text: f0(it.likes || 0) }),
          h('td', { text: f0(it.comments || 0) }),
          h('td', { text: f0(it.shares || 0) }),
          h('td', { text: f0(it.product_clicks || 0) }),
          h('td', { text: f0(it.orders || 0) }),
          h('td', { text: rpFull(it.gmv || 0) })
        );
      }));
      clear(r.tbHost).appendChild(h('table', { class: 'wide' },
        h('thead', null, h('tr', null, ['Tanggal', 'Toko', 'ID Video', 'Judul Video', 'Ditonton', 'Avg Watch', 'Likes', 'Komen', 'Share', 'Klik Produk', 'Pesanan', 'GMV Video'].map(function (t) { return h('th', { text: t }); }))),
        vtBody
      ));
    } else {
      // livestream
      r.bkPanel.hidden = true;
      var lSess = items.length;
      var lView = items.reduce(function (t, x) { return t + Number(x.viewers || 0); }, 0);
      var lPeak = items.reduce(function (t, x) { return Math.max(t, Number(x.peak_ccu || 0)); }, 0);
      var lLikes = items.reduce(function (t, x) { return t + Number(x.likes || 0); }, 0);
      var lAtc = items.reduce(function (t, x) { return t + Number(x.atc || 0); }, 0);
      var lOrd = items.reduce(function (t, x) { return t + Number(x.orders || 0); }, 0);
      var lGmv = items.reduce(function (t, x) { return t + Number(x.gmv || 0); }, 0);
      var aov = lOrd > 0 ? lGmv / lOrd : 0;
      var lConv = lView > 0 ? lOrd / lView : 0;
      setTile(pg, 'S1', 'Total Sesi Live', f0(lSess) + ' sesi', 'Penonton: ' + f0(lView) + ' • Peak CCU: ' + f0(lPeak));
      setTile(pg, 'S2', 'Penjualan Live Streaming', rpShort(lGmv), rpFull(lGmv));
      setTile(pg, 'S3', 'AOV / Konversi Live', rpShort(aov), f0(lOrd) + ' pesanan • Konv: ' + pct(lConv, 2));
      clear(r.minis);
      [
        ['Total Penonton', f0(lView)],
        ['Puncak Penonton (CCU)', f0(lPeak)],
        ['Masuk Keranjang (ATC)', f0(lAtc)],
        ['Likes / Pesanan', f0(lLikes) + ' / ' + f0(lOrd)]
      ].forEach(function (m) { r.minis.appendChild(h('div', null, h('dt', { text: m[0] }), h('dd', { text: m[1] }))); });

      var lList = items.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      var lMap = {}, lByDay = {}; lList.forEach(function (x, i) { x._d = i + 1; lMap[x._d] = x; lByDay[x._d] = [x.gmv || 0]; });
      var maxL = Math.max.apply(null, lList.map(function (x) { return x.gmv || 0; }).concat([10000]));
      r.chHead.textContent = 'Grafik Penjualan Sesi Live Streaming';
      r.chSub.textContent = 'GMV per sesi live Shopee (' + activeMonthLabel + ', ' + items.length + ' sesi).';
      legend(r.chLeg, [{ color: 'var(--c-bersih)', label: 'GMV Live' }]);
      pg.redraws = [function () {
        if (!lList.length) { clear(r.chHost).textContent = 'Belum ada sesi live di periode ini. Upload ekspor Excel/CSV Live dari Seller Centre di atas.'; return; }
        stackedChart(r.chHost, {
          n: lList.length, last: lList.length, max: maxL, height: 220, fmtTick: rpShort, aria: 'GMV Live Streaming',
          byDay: lByDay,
          series: [{ color: 'var(--c-bersih)', label: 'GMV Live' }],
          has: function (d) { return !!lMap[d]; },
          tip: function (d) { var x = lMap[d]; if (!x) return null; return { title: x.date + ' • ' + x.title, rows: [{ color: 'var(--c-bersih)', label: 'Penjualan Live', value: rpFull(x.gmv) }], foot: [{ label: 'Penonton', value: f0(x.viewers) }, { label: 'ATC', value: f0(x.atc || 0) }, { label: 'Pesanan', value: f0(x.orders) }] }; }
        });
      }];
      pg.draw();

      r.tbHead.textContent = 'Daftar Sesi Live Streaming';
      r.tbSub.textContent = 'Menampilkan metrik penonton, Peak CCU, ATC, pesanan, konversi, dan GMV (' + activeMonthLabel + ').';
      var ltBody = h('tbody', null, items.map(function (it) {
        return h('tr', null,
          h('td', { text: it.date || '–' }),
          h('td', { text: it.shop_name || 'Shopee' }),
          h('td', { text: it.session_id || '–' }),
          h('td', { text: String(it.title || '–').slice(0, 34) }),
          h('td', { text: it.duration_min ? f0(it.duration_min) + ' mnt' : '–' }),
          h('td', { text: f0(it.viewers || 0) }),
          h('td', { text: f0(it.peak_ccu || 0) }),
          h('td', { text: f0(it.atc || 0) }),
          h('td', { text: f0(it.orders || 0) }),
          h('td', { text: pct(it.conversion || (it.viewers > 0 ? (it.orders || 0) / it.viewers : 0), 2) }),
          h('td', { text: rpFull(it.gmv || 0) })
        );
      }));
      clear(r.tbHost).appendChild(h('table', { class: 'wide' },
        h('thead', null, h('tr', null, ['Tanggal', 'Toko', 'ID Sesi', 'Judul Sesi', 'Durasi', 'Penonton', 'Peak CCU', 'ATC', 'Pesanan', 'Konversi', 'GMV Live'].map(function (t) { return h('th', { text: t }); }))),
        ltBody
      ));
    }
  };
})(window.ZymunoApp);
