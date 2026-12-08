// This self-contained script runs from the operator's favourite on the official page.
(async () => {
  const origin = 'https://ancfcc-agent-pro.onrender.com'
  const path = location.pathname.replace(/\/$/, '').toLowerCase()
  if (location.origin === 'https://www.ancfcc.gov.ma' && path === '/suivicertificatspage') {
    const field = document.getElementById('TextBoxCode')
    if (!field || !window.opener) {
      alert('Ouvrez le suivi depuis le bouton « Suivre CPP » de votre dossier.')
      return
    }
    const channel = new MessageChannel()
    const timeout = setTimeout(() => {
      channel.port1.close()
      alert('Lien de suivi expiré. Rouvrez le suivi depuis votre dossier ou collez le CPP copié.')
    }, 8000)
    channel.port1.onmessage = event => {
      clearTimeout(timeout)
      channel.port1.close()
      const cpp = event.data
      if (typeof cpp !== 'string' || !cpp || cpp.length > 100) return
      field.value = cpp
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.dispatchEvent(new Event('change', { bubbles: true }))
      window.opener = null
      document.getElementById('TextBoxCapchaCode')?.focus()
    }
    window.opener.postMessage('ancfcc:request-cpp', origin, [channel.port2])
    return
  }
  const cadastral = path === '/plancadastralpage' || path === '/calculeandmappage'
  if (location.origin !== 'https://www.ancfcc.gov.ma' || (!cadastral && path !== '/certificatspage')) {
    alert('Ouvrez le formulaire officiel depuis le dossier ANCFCC.')
    return
  }
  const wait = async (read, message) => {
    for (let attempt = 0; attempt < 80; attempt++) {
      const value = read()
      if (value) return value
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    throw new Error(message)
  }
  const input = (field, value) => {
    if (!field) throw new Error('Champ officiel introuvable. Vérifiez le formulaire.')
    field.value = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const choose = async (select, label) => {
    const option = await wait(() => Array.from(select?.options || []).find(o => o.text.trim().toUpperCase() === label.trim().toUpperCase()), 'Option indisponible sur le portail : ' + label)
    input(select, option.value)
  }
  const byId = id => document.getElementById(id)
  if (window.__ancfccAssistant) { window.__ancfccAssistant.resume(); return }
  let data, running = false, paused = false, prepared = false, listening = false
  const panel = document.createElement('div')
  panel.style.cssText = 'position:fixed;right:16px;top:16px;z-index:2147483647;background:white;color:#123;padding:16px;border:2px solid #27634d;border-radius:12px;max-width:360px;box-shadow:0 4px 20px #777'
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  const action = document.createElement('button')
  action.type = 'button'
  action.textContent = 'Pause'
  panel.append(status, action)
  document.body.append(panel)
  const canon = value => value.trim().toUpperCase().replace(/[^\p{L}\p{N}]/gu, '')
  const key = title => canon(title.office) + ':' + [title.number.replace(/^0+(?=\d)/, ''), canon(title.index), canon(title.special)].join('/')
  const rows = () => Array.from(document.querySelectorAll('#documentTable tbody tr')).filter(row => row.cells.length >= 2 && row.cells[0].textContent.trim())
  const rowKey = row => {
    const reference = row.cells[0].textContent.trim()
    // Cadastral forms prefix land titles with T and requisitions with R.
    const title = cadastral ? reference.replace(/^T\s*(?=\d)/i, '') : reference
    const match = title.match(/^(\d+)\s*\/\s*([\p{L}\p{N}]+)(?:\s*\/ ?\s*|\s+)?(.*?)$/u)
    if (!match) throw new Error('Format du titre non reconnu sur le portail. Vérifiez la ligne avant de continuer.')
    return key({office:row.cells[1].textContent,number:match[1],index:match[2],special:match[3]})
  }
  const checked = () => {
    const keys = rows().map(rowKey)
    if (new Set(keys).size !== keys.length) throw new Error('Un titre est présent plusieurs fois sur le portail. Retirez le doublon avant de reprendre.')
    if (keys.some(k => !data.titles.some(t => key(t) === k))) throw new Error('Un titre du portail ne correspond pas au dossier. Vérifiez la liste avant de reprendre.')
    return new Set(keys)
  }
  const progress = message => { status.textContent = (data ? checked().size + ' / ' + data.titles.length + ' titre(s) ajouté(s). ' : '') + message }
  async function run() {
    if (running) return
    running = true; paused = false; action.textContent = 'Pause'; action.disabled = false
    try {
      status.textContent = 'Chargement du dossier…'
      if (!data) {
        if (!window.opener) throw new Error('Revenez au dossier et utilisez « Ouvrir et préremplir ». Gardez les deux onglets ouverts.')
        data = await new Promise((resolve, reject) => {
          const channel = new MessageChannel()
          const timer = setTimeout(() => { channel.port1.close(); reject(new Error('Dossier expiré. Rouvrez le portail depuis le dossier.')) }, 8000)
          channel.port1.onmessage = event => { clearTimeout(timer); channel.port1.close(); resolve(event.data) }
          window.opener.postMessage('ancfcc:request-draft', origin, [channel.port2])
        })
        window.opener = null
      }
      if (!data.titles?.length) throw new Error('Le dossier ne contient aucun titre.')
      if (new Set(data.titles.map(key)).size !== data.titles.length) throw new Error('Le dossier contient des titres en double. Corrigez-le puis rouvrez le portail.')
      checked()
      if (!prepared) {
        const person = document.querySelector('input[name="typeDemandeur"][value="persPhysique"]') || document.querySelector('input[id="typeDemandeur"][value="persPhysique"]')
        if (!person) throw new Error('Choix Particulier introuvable.')
        if (!person.checked) person.click()
        await wait(() => byId('TextBoxNom')?.getBoundingClientRect().width, 'Formulaire particulier indisponible.')
        await choose(byId('DropDownTypeIdentite'), 'CIN')
        for (const [id, value] of Object.entries(data.fields)) input(byId(id), value)
        prepared = true
      }
      if (new Set(data.titles.map(t => t.office)).size > 1) throw new Error('Le portail conserve une seule conservation par demande. Préparez un dossier par conservation.')
      const office = byId('DropDownConservation')
      if (office?.disabled) {
        if (canon(office.selectedOptions[0]?.textContent || '') !== canon(data.titles[0].office)) throw new Error('La conservation verrouillée ne correspond pas au dossier.')
      } else if (canon(office?.selectedOptions[0]?.textContent || '') !== canon(data.titles[0].office)) await choose(office, data.titles[0].office)
      for (const [i, title] of data.titles.entries()) {
        if (checked().has(key(title))) continue
        if (paused) { progress('En pause.'); return }
        progress('Ajout du titre ' + (i + 1) + '…')
        if (cadastral && byId('DropDownCategorie')?.value !== '1') await choose(byId('DropDownCategorie'), 'Titre')
        input(byId('TextBoxReference'), title.number)
        await choose(byId('DLLIndice'), title.index)
        const special = byId('DLLIndiceSpecial')
        if (title.special) await choose(special, title.special)
        else input(special, '')
        const add = Array.from(document.querySelectorAll('a')).find(a => a.textContent.includes('ajouter un titre foncier') && a.getBoundingClientRect().width)
        if (!add) throw new Error('Bouton d’ajout introuvable sur le portail.')
        if (paused) { progress('En pause.'); return }
        if (checked().has(key(title))) continue
        add.click()
        await wait(() => checked().has(key(title)), 'Titre ' + (i + 1) + ' non ajouté. Vérifiez le message du portail avant de continuer.')
      }
      progress('Saisissez le CAPTCHA puis acceptez les mentions légales. Si elles sont déjà cochées, appuyez sur Entrée.')
      if (listening) return
      const captcha = byId('TextBoxCapchaCode'), terms = byId('chkTerms'), next = byId('SWitchToNext')
      if (!captcha || !terms || !next) throw new Error('Vérifiez la fin du formulaire officiel.')
      const advance = () => {
        try { if (paused || checked().size !== data.titles.length) return }
        catch (error) { status.textContent = error.message; return }
        if (!captcha.value.trim() || !terms.checked || next.disabled) return
        terms.removeEventListener('change', advance)
        captcha.removeEventListener('keydown', enter)
        next.click()
      }
      const enter = event => { if (event.key === 'Enter') { event.preventDefault(); advance() } }
      listening = true
      terms.addEventListener('change', advance)
      captcha.addEventListener('keydown', enter)
      captcha.focus()
      captcha.scrollIntoView({block:'center'})
    } catch (error) { status.textContent = error.message + ' Après correction, cliquez sur Reprendre.' }
    finally { running = false; action.disabled = false; action.textContent = 'Reprendre' }
  }
  action.addEventListener('click', () => {
    if (running) { paused = true; action.textContent = 'Pause en cours…'; action.disabled = true }
    else run()
  })
  window.__ancfccAssistant = { resume: run }
  await run()
})()
