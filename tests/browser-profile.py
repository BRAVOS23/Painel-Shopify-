"""Perfil privado e recuperação por email com Firebase Auth emulado."""
import json, os, shutil
from playwright.sync_api import sync_playwright, expect

fixture=json.loads(os.environ['PROFILE_FIXTURE'])
errors=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(12000)
    page.on('pageerror',lambda error:errors.append(str(error)))
    def shot(name):
        if os.environ.get('PROFILE_SHOTS'):
            page.screenshot(path=os.path.join(os.environ['PROFILE_SHOTS'],name+'.png'),animations='disabled')
    def login(email):
        page.fill('#cloudEmail',email)
        page.fill('#cloudPassword',fixture['password'])
        page.click('#cloudLoginForm button[type=submit]')
        page.click('#accountMenuButton')
        expect(page.locator('#cloudIdentity')).to_contain_text(email)
    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert page.locator('#accountDialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    def photo(colour):
        # Two-tone PNG fixture created locally. Capture the draft without sending it.
        page.evaluate("""async colour=>{
            const c=document.createElement('canvas'); c.width=640; c.height=360;
            const context=c.getContext('2d');
            context.fillStyle=colour;context.fillRect(0,0,640,360);
            context.fillStyle='#b2f2de';context.fillRect(0,0,300,360);
            context.font='bold 160px sans-serif';context.textAlign='center';
            context.fillText('PM',460,235);
            const f=new File([await new Promise(resolve=>c.toBlob(resolve))],'teste.png',{type:'image/png'});
            const dt=new DataTransfer();dt.items.add(f);
            const input=document.querySelector('#profileFile'); input.files=dt.files;
            input.dispatchEvent(new Event('change'));
        }""",colour)
        expect(page.locator('#profilePreview')).to_be_visible()
        expect(page.locator('#profileCrop')).to_be_visible()
        before=page.locator('#profilePreview').evaluate('c=>c.toDataURL()')
        page.locator('#profileCrop').press('End')
        assert before!=page.locator('#profilePreview').evaluate('c=>c.toDataURL()')
    page.goto(fixture['url'])
    page.click('#cloudReset')
    expect(page.locator('#entryTitle')).to_have_text('Recuperar acesso')
    expect(page.locator('#cloudPassword')).to_be_hidden()
    page.fill('#cloudEmail','sem-conta-'+fixture['owner'])
    page.click('#cloudLoginForm button[type=submit]')
    expect(page.locator('#cloudLoginMessage')).to_contain_text('pasta de spam')
    neutral=page.locator('#cloudLoginMessage').inner_text()
    page.fill('#cloudEmail',fixture['owner'])
    page.click('#cloudLoginForm button[type=submit]')
    expect(page.locator('#cloudLoginMessage')).to_contain_text('pasta de spam')
    assert page.locator('#cloudLoginMessage').inner_text()==neutral
    shot('Recuperar-acesso')
    page.click('#cloudSignup')
    expect(page.locator('#cloudPassword')).to_be_visible()
    login(fixture['owner'])
    expect(page.locator('#profilePhoto')).to_be_hidden()
    page.set_input_files('#profileFile',{'name':'invalida.jpg','mimeType':'image/jpeg','buffer':b'invalida'})
    expect(page.locator('#profileStatus')).to_contain_text('JPG')
    photo('#00765c')
    expect(page.locator('#profilePhoto')).to_be_hidden()
    for width in [320,390,1280]:
        page.set_viewport_size({'width':width,'height':844})
        fits()
    shot('Perfil-previsualizacao')
    page.click('#profileSave')
    expect(page.locator('#profileStatus')).to_have_text('Foto guardada.')
    expect(page.locator('#profilePhoto')).to_be_visible()
    expect(page.locator('#accountMenuButton img')).to_be_visible()
    saved=page.locator('#profilePhoto').get_attribute('src')
    assert saved.startswith('data:image/jpeg;base64,') and len(saved)<65560
    assert page.locator('#profilePhoto').evaluate('async img=>{await img.decode();return img.naturalWidth===192 && img.naturalHeight===192}')
    page.reload()
    page.click('#accountMenuButton')
    expect(page.locator('#profilePhoto')).to_be_visible()
    assert page.locator('#profilePhoto').get_attribute('src')==saved
    page.click('#profileRecovery summary')
    page.click('#profileReset')
    expect(page.locator('#recoveryStatus')).to_contain_text('pasta de spam')
    page.set_viewport_size({'width':390,'height':844})
    fits()
    page.locator('#accountDialog').evaluate('dialog=>dialog.scrollTop=0')
    shot('Perfil-e-recuperacao')
    page.click('#alternateEdit')
    page.fill('#alternateEmail','reserva@example.test')
    page.fill('#alternatePassword',fixture['password'])
    expect(page.locator('#alternateForm button[type=submit]')).to_have_text('Guardar por confirmar')
    page.click('#alternateForm button[type=submit]')
    expect(page.locator('#alternateFeedback')).to_contain_text('Por confirmar')
    expect(page.locator('#alternateProof')).to_be_hidden()
    page.locator('#accountDialog').evaluate('d=>d.scrollTop=0')
    shot('Email-por-confirmar')
    page.click('#profileReset')
    expect(page.locator('#recoveryStatus')).to_contain_text('Já pediste')
    photo('#064e70')
    page.click('#profileCancel')
    assert page.locator('#profilePhoto').get_attribute('src')==saved
    photo('#064e70')
    page.click('#profileSave')
    expect(page.locator('#profileStatus')).to_have_text('Foto guardada.')
    assert page.locator('#profilePhoto').get_attribute('src')!=saved
    page.click('#profileRemove')
    page.click('#profileSave')
    expect(page.locator('#profileStatus')).to_have_text('Foto removida.')
    expect(page.locator('#accountMenuButton img')).to_be_hidden()
    photo('#064e70')
    page.click('#profileSave')
    expect(page.locator('#profileStatus')).to_have_text('Foto guardada.')
    page.click('#cloudLogout')
    expect(page.locator('#cloudLoginForm')).to_be_visible()
    login(fixture['other'])
    expect(page.locator('#profilePhoto')).to_be_hidden()
    assert page.locator('#profilePhoto').get_attribute('src') is None
    assert page.locator('#accountMenuButton img').get_attribute('src') is None
    assert not errors,errors
    browser.close()
