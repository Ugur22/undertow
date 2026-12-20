import { playRadio, stopRadio } from './audio'
import { resalePercent } from './campaign'

const clips = import.meta.glob<string>(['./radio/*.mp3', '!./radio/broadside.mp3', '!./radio/refund.mp3', '!./radio/terms.mp3', '!./radio/win5.mp3'], { eager: true, import: 'default' })

const dialogue = {
  welcome: [[0, 'Hoş geldin aslanım!'], [1.45, 'Çay hazır.'], [2.44, 'Söyle bakalım, uçağa ne takıyoruz?']],
  slug: [[0, 'Klasiklere döndük demek.'], [1.87, 'Tarzını beğendim evladım.']],
  salvo: [[0, 'İki roket birden!'], [2.5, 'İkisini de kaçırırsan çaylar senden.']],
  laser: [[0, 'Hizaya getir evladım.'], [1.5, 'Bu lazerler delip geçer.']],
  spread: [[0, 'Koca bir filo mu var?'], [1.55, 'Güzel.'], [2.35, 'Geniş namluları taktım.']],
  drones: [[0, 'İki dron da hazır evladım.'], [1.4, 'Sen yön ver, onlar ateş etsin.']],
  tracker: [[0, 'Önünde tut yeter.'], [1.23, 'Gerisini takip lazeri halleder.']],
  eclipse: [[0, 'Ateşlerini yakala.'], [1.33, 'Üç yay dolunca hepsini geri yolla!']],
  swarm: [[0, 'Sen uçağı sür.'], [1.12, 'Bırak, güdümlü roketler kovalasın.']],
  repair: [[0, 'Tamir kiti hazır. Hasar alınca kendiliğinden devreye girer.']],
  shield: [[0, 'Altın kalkan hazır. Bir canın daha var.']],
  bomb: [[0, 'İki nükleeri birleştirmek için çift bas.'], [2.46, 'Fitile dikkat et!']],
  horizon: [[0, 'Sana kara delik sattım.'], [1.55, 'Çayımdan uzak tut.']],
  sold: [[0, 'Anlaştık evladım. Paran hesabında.']],
  reset: [[0, 'Çift topu geri taktım.'], [1.42, 'İşte iaden.']],
  terms: [[0, `Silahları ve kullanılmamış nükleerleri satış fiyatının %${resalePercent}’ine geri alırım.`]],
  brief1: [[0, 'Aslanım!'], [0.85, 'Uçuş şifrelerimizi çalmışlar.'], [2.58, 'Çay kutusuna saklamıştım.'], [4.14, 'Boğaz’ı geçmeden yakala şunları!']],
  brief2: [[0, 'Kapadokya’da balonların arasına bir konvoy gizlemişler.'], [3.25, 'Uçhisar’daki aktarıcıyı vur.']],
  brief3: [[0, 'Radarda senin adınla uçan iki uçak var.'], [2.6, 'Antalya’da sahte olanı bul, peşini bırakma.']],
  brief4: [[0, 'Savunmayı aş ki sinyalin izini sürelim.']],
  brief5: [[0, 'İstanbul’a iniş izni almışlar!'], [2.1, 'Dubai’deki komuta hattını hemen kes!']],
  tip1: [[0, 'Düşmanın burnu kızarınca hemen kaç.'], [2.13, 'Bana güven.']],
  tip2: [[0, 'Bırak füzeler yaklaşsın.'], [1.58, 'Sonra çapraz kır.']],
  tip3: [[0, 'Lazerlerin arasındaki boşluğu gör.'], [2.08, 'Oradan dal.']],
  tip4: [[0, 'Önce kanat, sonra burun, sonra yine kanat.'], [3.12, 'Atışları say.']],
  tip5: [[0, 'Son karşılaşma için bir bomba sakla.'], [2.26, 'Sonra bana teşekkür edersin.']],
  breakwater: [[0, 'Başardın aslanım!'], [1.3, 'Hepsi denize yöneldi.']],
  win1: [[0, 'Aferin aslanım!'], [2.5, 'Hani Boğaz’da çay içeceklerdi?'], [5.25, 'Ama işimiz henüz bitmedi.'], [7.4, 'Şifreleri Kapadokya’ya göndermişler.'], [10.1, 'Şimdi sıra onlarda.']],
  win2: [[0, 'İşte bu!'], [1, 'Konvoy radarda.'], [2.38, 'Bir kargo uçağı Antalya’ya kaçıyor.'], [4.86, 'Üstelik bizim adımızı kullanıyor!']],
  win3: [[0, 'İkinci uçağın içi boşmuş evladım.']],
  win4: [[0, 'Sinyalin kaynağını bulduk.'], [1.64, 'Dubai!'], [2.5, 'Bizim adımıza koca bir filo kaldıracaklar.'], [5.02, 'Buna izin verme.']],
  win6: [[0, 'Başardın aslanım!'], [1.3, 'İstanbul seni bekliyor.'], [2.89, 'Şifreleri değiştirdim.'], [4.36, 'Bu sefer çayı sen getir.']],
  loss1: [[0, 'Uçak gitti ama sen sağsın.'], [3.23, 'Canın sağ olsun evladım.']],
  loss2: [[0, 'Hani bu sefer çizik bile olmayacaktı?'], [2.87, 'Haydi, bir daha!']],
  loss3: [[0, 'Başını dik tut aslanım.'], [1.6, 'Daha işimiz bitmedi.']],
} as const

export type Line = keyof typeof dialogue
export const briefings = ['brief1', 'brief2', 'brief3', 'brief4', 'brief5', 'tip3'] as const
export const tips = ['tip1', 'tip2', 'tip3', 'tip4', 'tip5', 'tip2'] as const
export const victories = ['win1', 'win2', 'win3', 'win4', 'breakwater', 'win6'] as const
export const defeats = ['loss1', 'loss2', 'loss3'] as const

export function radio(screen: HTMLElement, enable: () => void) {
  const template = document.getElementById('radio-control') as HTMLTemplateElement
  const button = template.content.firstElementChild!.cloneNode(true) as HTMLButtonElement
  screen.querySelector('.station')!.append(button)
  const label = screen.querySelector('.radio-action')!
  const line = screen.querySelector<HTMLElement>('.dialogue')!
  button.disabled = document.getElementById('audio')!.classList.contains('muted')

  return function tune(id: Line, mode: 'play' | 'ready' | 'victory' = 'play') {
    stopRadio()
    line.replaceChildren()
    const cues = dialogue[id].map(([at, text]) => {
      const span = document.createElement('span')
      span.textContent = text
      line.append(span, ' ')
      return { at, span }
    })
    const clip = clips[`./radio/${id === 'swarm' ? 'rocket' : id}.mp3`]
    button.hidden = !clip
    if (!clip) return
    let active: HTMLElement | undefined
    function update(seconds: number | null) {
      const cue = seconds === null ? undefined : cues.filter(cue => cue.at <= seconds).at(-1)?.span
      if (cue !== active) {
        active?.classList.remove('current')
        active = cue
        active?.classList.add('current')
        screen.classList.toggle('playing', !!active)
      }
      if (seconds === null) {
        label.textContent = 'Replay'
        button.onclick = () => listen(false)
      }
    }
    function listen(afterVictory: boolean) {
      enable()
      label.textContent = 'Skip'
      button.onclick = stopRadio
      playRadio(clip, afterVictory, update)
    }
    label.textContent = 'Play'
    button.onclick = () => listen(false)
    if (mode !== 'ready' && !button.disabled) listen(mode === 'victory')
  }
}
