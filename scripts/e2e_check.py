import json, sys
from playwright.sync_api import sync_playwright
OUT='/home/claude/tenggat/docs/screenshots/'
URL='http://localhost:5173/'
res=[]
def check(name, cond, extra=''):
    res.append((name, bool(cond), extra)); print(('PASS' if cond else 'FAIL'), name, extra)

with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1366,'height':900}, color_scheme='light', locale='id-ID')
    page=ctx.new_page()
    errors=[]
    page.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL); page.wait_for_selector('.empty')
    page.screenshot(path=OUT+'01-keadaan-kosong.png')
    check('Keadaan kosong tampil', page.locator('.empty').is_visible())

    page.get_by_role('button', name='Muat contoh data').click()
    page.wait_for_selector('.card')
    check('5 kartu contoh termuat', page.locator('.card').count()==5)
    check('Ringkasan menyebut keterlambatan', 'melewati tenggat' in page.locator('.summary__headline').inner_text())
    page.screenshot(path=OUT+'02-papan-tugas.png', full_page=True)

    # validasi formulir
    page.get_by_role('button', name='Tambah tugas').first.click()
    page.get_by_role('button', name='Tambah tugas').last.click()
    check('Galat validasi tampil', page.locator('.field__error').count()>=3)
    page.screenshot(path=OUT+'03-validasi-formulir.png')
    # isi valid
    page.fill('#f-title','Implementasi fitur ekspor data')
    page.fill('#f-course','Pengembangan Aplikasi Berbasis Web')
    import datetime
    d=(datetime.date.today()+datetime.timedelta(days=4)).isoformat()
    page.fill('#f-deadline', d)
    page.select_option('#f-priority','tinggi')
    page.fill('#f-desc','Siapkan fitur ekspor JSON dan uji impor.')
    page.screenshot(path=OUT+'04-formulir-tugas.png')
    page.get_by_role('button', name='Tambah tugas').last.click()
    page.wait_for_selector('.toast')
    check('Tugas baru muncul (6 kartu)', page.locator('.card').count()==6)

    # drag and drop todo -> doing
    card=page.locator('.column--todo .card', has_text='Implementasi fitur ekspor data')
    card.drag_to(page.locator('.column--doing .column__body'))
    page.wait_for_timeout(200)
    check('Drag-and-drop memindahkan kartu', page.locator('.column--doing .card', has_text='Implementasi fitur ekspor data').count()==1)

    # tombol status
    page.locator('.column--doing .card', has_text='Implementasi fitur ekspor data').get_by_role('button', name='Selesai', exact=True).click()
    completed_card = page.locator('.column--done .card', has_text='Implementasi fitur ekspor data')
    completed_card.wait_for()
    check('Tombol status memindahkan ke Selesai', completed_card.count()==1)

    # filter
    page.fill('#q','proposal')
    check('Pencarian menyaring', page.locator('.card').count()==1)
    page.fill('#q','')
    page.select_option('#fp','tinggi')
    check('Filter prioritas', page.locator('.card').count()>=2 and all('Tinggi' in t for t in page.locator('.prio').all_inner_texts()))
    page.get_by_role('button', name='Hapus filter').click()

    # persistensi
    page.reload(); page.wait_for_selector('.card')
    check('Data bertahan setelah reload', page.locator('.card').count()==6)

    # ekspor
    with page.expect_download() as dl:
        page.get_by_role('button', name='Ekspor').click()
    path=dl.value.path(); data=json.load(open(path))
    check('Ekspor JSON valid', data['app']=='tenggat' and len(data['tasks'])==6)

    # impor file rusak lalu valid
    open('/tmp/rusak.json','w').write('{bukan json')
    page.set_input_files('input[type=file]','/tmp/rusak.json')
    page.wait_for_selector('.toast--error')
    check('Impor berkas rusak ditolak', 'bukan JSON' in page.locator('.toast--error').first.inner_text())
    page.set_input_files('input[type=file]', path)
    page.wait_for_timeout(300)
    check('Impor ulang: duplikat dilewati', page.locator('.card').count()==6)

    # hapus dengan konfirmasi + Escape
    page.locator('.card').first.get_by_role('button', name='Hapus').click()
    check('Dialog konfirmasi tampil', page.get_by_role('dialog').is_visible())
    page.keyboard.press('Escape')
    check('Escape menutup dialog', page.get_by_role('dialog').count()==0 and page.locator('.card').count()==6)

    # mode gelap
    page.get_by_role('button', name='Mode gelap').click()
    check('Mode gelap aktif', page.evaluate("document.documentElement.dataset.theme")=='dark')
    page.screenshot(path=OUT+'05-mode-gelap.png', full_page=True)
    page.get_by_role('button', name='Mode gelap', pressed=True).click()

    # mobile
    m=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, locale='id-ID'); mp=m.new_page()
    mp.goto(URL); mp.evaluate("localStorage.setItem('tenggat:tasks:v1', %s)" % json.dumps(json.dumps(data['tasks'])))
    mp.reload(); mp.wait_for_selector('.card')
    overflow=mp.evaluate("document.documentElement.scrollWidth > window.innerWidth")
    check('Tanpa scroll horizontal di 390px', not overflow)
    mp.screenshot(path=OUT+'06-tampilan-ponsel.png', full_page=False)

    check('Tanpa galat konsol', not errors, str(errors))
    b.close()
fails=[r for r in res if not r[1]]
print('\nTOTAL', len(res), 'FAIL', len(fails)); sys.exit(1 if fails else 0)
