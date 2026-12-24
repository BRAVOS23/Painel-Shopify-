"""Prévia local e configuração de campos com dados sintéticos."""
import json, os, shutil
from playwright.sync_api import sync_playwright, expect

fixture=json.loads(os.environ['IMPORT_FIXTURE'])
errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(8000)
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(fixture['url'],wait_until='networkidle')
    page.fill('#cloudEmail',fixture['email'])
    page.fill('#cloudPassword',fixture['password'])
    page.click('#cloudLoginForm button[type=submit]')
    page.click('#accountMenuButton')
    page.click('#accountTabIntegracoes')
    page.click('#shopifyFormHelp')
    page.click('#shopifyDemo')
    expect(page.locator('#shopifyValues')).to_contain_text('Cliente de exemplo')
    expect(page.locator('#shopifyNativeImportBtn')).to_be_hidden()
    page.click('#shopifyDiscover')
    page.select_option('#shopifyMap_contacto','telefone do cliente')
    page.select_option('#shopifyMap_local','telefone do cliente')
    expect(page.locator('#shopifyNativeImportBtn')).to_be_disabled()
    page.select_option('#shopifyMap_local','bairro escolhido')
    expect(page.locator('#shopifyValues')).to_contain_text('Matola')
    page.click('#shopifyNativeImportBtn')
    expect(page.locator('#shopifyNativeMsg')).to_contain_text('Campos guardados')
    assert not page.evaluate("window.cloudBackend.read('vendas')")
    header='Id,Financial Status,Fulfillment Status,Created at,Lineitem name,Lineitem quantity,Subtotal,Note Attributes\n'
    line='347,pending,unfulfilled,2026-05-05,Caneca,1,120,"Contacto: 840000002\nBairro: Maputo\nNome: <b>Teste</b>"\n'
    def select_csv(raw):
        page.set_input_files('#shopifyNativeFile',{'name':'loja.csv','mimeType':'text/csv','buffer':raw.encode()})
    select_csv(header+line.replace('2026-05-05','2026-02-30'))
    expect(page.locator('#shopifyNativeMsg')).to_contain_text('data de criação')
    select_csv(header+line+line)
    expect(page.locator('#shopifyCheck')).to_contain_text('Repetições ignoradas')
    expect(page.locator('#shopifyValues b')).to_have_count(0)
    expect(page.locator('#shopifyValues')).to_contain_text('<b>Teste</b>')
    for width in [320,390,1280]:
        page.set_viewport_size({'width':width,'height':850})
        assert page.locator('#shopifyImportGuide').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    page.click('#shopifyNativeImportBtn')
    expect(page.locator('#shopifyNativeMsg')).to_contain_text('1 pedido novo')
    expect(page.locator('#cloudSaveStatus')).to_have_text('Dados guardados')
    select_csv(header+line)
    expect(page.locator('#shopifyCheck')).to_contain_text('Pedidos sem alterações')
    expect(page.locator('#shopifyNativeImportBtn')).to_be_disabled()
    page.keyboard.press('Escape')
    expect(page.locator('#shopifyValues')).to_be_empty()
    assert not errors,errors
    browser.close()
