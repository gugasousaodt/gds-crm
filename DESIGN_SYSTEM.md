# GDS Digital — Design System v1.0

Referência de design e implementação para o site, Instagram e materiais comerciais. A direção editorial, cores e fontes foram adotadas como base; medidas, estados, proporções e componentes são especificações propostas, não código testado.

## 1. Fundamentos
Direção: Premium Editorial Digital, influências de Swiss Design, grids e tipografia editorial. Contraste forte, espaço negativo, hierarquia, assimetria equilibrada, linhas finas, numeração e projetos como protagonistas. Evitar neon, gradientes genéricos, blobs, esferas 3D decorativas, glassmorphism, cards repetitivos, excesso de bento e estética SaaS.

## 2. Paleta
| Token | HEX | Uso |
|---|---|---|
| Obsidian Black | #0D0D0D | Fundo escuro, títulos, botões |
| Warm Ivory | #F5F1EA | Fundo claro, texto invertido |
| Graphite | #2A2A2A | Texto secundário, superfície escura |
| Soft Stone | #D9D4CC | Divisórias, bordas, apoio |
| Burnt Red | #A44638 | Assinatura, detalhes, CTA pontual |

Proporção sugerida: 55% Ivory, 25% Black, 15% neutros, 5% Accent. Não é uma regra rígida por seção. Não usar vermelho como texto pequeno em fundo escuro sem verificar contraste.

## 3. Tokens CSS
```css
:root {
  --brand-black: #0D0D0D;
  --brand-ivory: #F5F1EA;
  --brand-graphite: #2A2A2A;
  --brand-stone: #D9D4CC;
  --brand-accent: #A44638;
  --brand-white: #FFFFFF;
  --brand-muted-light: #6B665F;
  --brand-muted-dark: #A8A29E;
  --brand-dark-border: #353535;
  --brand-accent-hover: #8C392E;
  --color-background: var(--brand-ivory);
  --color-foreground: var(--brand-black);
  --color-surface: var(--brand-white);
  --color-surface-secondary: var(--brand-stone);
  --color-primary: var(--brand-black);
  --color-primary-foreground: var(--brand-ivory);
  --color-accent: var(--brand-accent);
  --color-accent-foreground: var(--brand-white);
  --color-text-primary: var(--brand-black);
  --color-text-secondary: var(--brand-graphite);
  --color-text-muted: var(--brand-muted-light);
  --color-border: var(--brand-stone);
  --color-focus: var(--brand-accent);
  --color-success: #237A4B;
  --color-error: #B42318;
  --color-warning: #946200;
  --font-heading: 'Manrope', sans-serif;
  --font-body: 'Inter', sans-serif;
  --heading-display: clamp(3rem, 7vw, 6rem);
  --heading-h1: clamp(2.75rem, 6vw, 5rem);
  --heading-h2: clamp(2rem, 4vw, 3.5rem);
  --heading-h3: clamp(1.5rem, 2.5vw, 2.25rem);
  --leading-display: 1.05;
  --leading-heading: 1.12;
  --leading-body: 1.65;
  --tracking-display: -0.055em;
  --tracking-heading: -0.04em;
  --tracking-label: 0.12em;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --space-7: 40px;
  --space-8: 48px;
  --space-9: 64px;
  --space-10: 80px;
  --space-11: 96px;
  --space-12: 128px;
  --space-13: 160px;
  --container-max: 1440px;
  --container-content: 1200px;
  --container-narrow: 800px;
  --page-gutter: clamp(20px, 5vw, 80px);
  --section-padding: clamp(64px, 9vw, 128px);
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-xl: 16px;
  --radius-full: 9999px;
  --shadow-sm: 0 2px 8px rgba(13,13,13,.05);
  --shadow-md: 0 8px 32px rgba(13,13,13,.08);
  --duration-fast: 180ms;
  --duration-normal: 300ms;
  --duration-slow: 600ms;
  --ease-standard: cubic-bezier(.25,.1,.25,1);
  --ease-reveal: cubic-bezier(.22,1,.36,1);
  --z-header: 50;
  --z-overlay: 100;
  --z-modal: 200;
}
[data-theme='dark'] {
  --color-background: var(--brand-black);
  --color-foreground: var(--brand-ivory);
  --color-surface: #171717;
  --color-surface-secondary: var(--brand-graphite);
  --color-primary: var(--brand-ivory);
  --color-primary-foreground: var(--brand-black);
  --color-text-primary: var(--brand-ivory);
  --color-text-secondary: var(--brand-stone);
  --color-text-muted: var(--brand-muted-dark);
  --color-border: var(--brand-dark-border);
  --color-focus: var(--brand-ivory);
}
```
Seções escuras podem usar tema local; não é obrigatório um seletor de tema.

## 4. Tipografia
Manrope 600–800: headlines, títulos, números expressivos. Inter 400–600: texto, labels, navegação, botões e formulários. Preferir WOFF2 otimizado, somente pesos necessários.

| Elemento | Peso | Desktop | Mobile |
|---|---:|---:|---:|
| Display (Manrope) | 800 | 96px | 48px |
| H1 | 800 | 80px | 44px |
| H2 | 700 | 56px | 32px |
| H3 | 700 | 36px | 24px |
| H4 | 600 | 24px | 20px |
| Body large (Inter) | 400 | 20px | 18px |
| Body | 400 | 16px | 16px |
| Small | 400 | 14px | 14px |
| Label | 500 | 12px | 12px |
| Button | 600 | 14–16px | 14–16px |

Títulos preferencialmente à esquerda, tracking negativo moderado, labels curtos em caixa alta, linhas de leitura ~55–75 caracteres. Usar clamp para adaptar ao viewport e evitar cortes. Fontes: https://fonts.google.com/specimen/Manrope e https://fonts.google.com/specimen/Inter.

## 5. Logo
Conceito atual: GDS em tipografia forte, ponto/quadrado vermelho, fundo preto e letras off-white; avatar já criado. Logo completo proposto: GDS. digital. Versões necessárias: horizontal, compacta, positiva, negativa, monocromática e favicon reduzido opcional. Preservar proporções; área de proteção inicial de meia altura do G; não adicionar sombras, gradientes ou símbolos genéricos. O arquivo oficial fornecido pelo usuário prevalece. O vetor final ainda não foi fornecido; não recriar a marca com fontes aproximadas e chamar de oficial.

## 6. Grid e espaçamento
Desktop 12 colunas (gap 24–32px), tablet 8 (20–24px), mobile 4 (16px). Composições 7/5 ou 8/4, assimetria equilibrada, imagens amplas, alternância de superfícies. Container 1440px, conteúdo 1200px, leitura 800px. Margens desktop 64–80px, tablet 32–48px, mobile 20–24px. Breakpoints: 640, 768, 1024, 1280, 1536px. Seções 96–128px desktop, 64–80px mobile; gap headline/texto 24–32px desktop e 16–24px mobile. Usar escala 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96, 128, 160px.

## 7. Componentes
| Componente | Padrão |
|---|---|
| Header | Logo esquerda, navegação objetiva, CTA direita; 72–88px desktop / 64–72px mobile, sticky opcional |
| Botão primário | Preto/ivory ou inverso; Inter 600, altura 48px+, padding 24–32px, radius 4–8px |
| Botão accent | Vermelho e branco, hover #8C392E, uso pontual |
| Botão secundário | Transparente, borda 1px, contraste e hover claros |
| Link editorial | Inter 500–600, seta discreta, underline/hover |
| Section label | Inter 500, 12–13px, tracking 0.10–0.14em, caixa alta e numeração opcional |
| Project card | Imagem dominante, nome, categoria, contexto, link; 16:10 desktop, 4:3 editorial, 3:4 mobile |
| Service card | Número, título, descrição, aplicação, CTA; preferir listas e divisórias |
| Process step | Número expressivo, título e descrição |
| Depoimento | Texto real, nome autorizado, contexto; sem números inventados |
| Formulário | Label visível, input 48px+, foco/erro claros, campos mínimos |
| FAQ | Accordion acessível, linhas finas, sem decoração excessiva |
| Footer | Preto, logo, canais oficiais, navegação e CTA opcional |

Bordas 1px; imagens radius 0–8px, cards 0–12px; evitar cápsulas e sombras pesadas. Ícones Lucide outline, 16/20/24/32px, stroke 1.5–2. Preferir ArrowUpRight, ArrowRight, Menu, X, Plus, Minus, Check, Monitor, Smartphone, Mail, Layers.

## 8. Direção de arte
Projetos reais e conceitos identificados como protagonistas: screenshots, Hero, desktop/mobile, gravações, detalhes e comparativos. Mockups com fundo neutro, luz suave, sombras realistas. Fotografia complementar: arquitetura minimalista, concreto, travertino, materiais naturais, dispositivos. Sem equipes fictícias, robôs, foguetes, bancos corporativos genéricos. Microrrotulagem: GDS. / STUDIO, SELECTED WORK, INSIGHTS, METHOD, REDESIGN, CASE STUDY. Texto comercial principal em pt-BR.

## 9. Motion
Hover 180–250ms; botões 200–300ms; text reveal 400–600ms; image reveal 600–900ms; stagger 60–100ms. Easing .22,1,.36,1. Usar transform e opacity, fade, mask, zoom sutil e transições funcionais. Não bloquear scroll, esconder conteúdo essencial, ou animar tudo. Respeitar prefers-reduced-motion e simplificar no mobile.

## 10. Responsividade, acessibilidade e performance
Mobile-first; reorganizar hierarquia, não apenas reduzir o desktop. Sem overflow, CTAs confortáveis (preferir 44px+), margens 20–24px, foco visível, teclado, HTML semântico, labels, alt, headings coerentes. Referência WCAG 2.2 AA: contraste 4.5:1 texto comum e 3:1 texto grande; validar estados e pares reais. Usar WebP/AVIF, srcset, lazy abaixo da dobra, priorizar LCP, poster de vídeo, fontes otimizadas, dimensões reservadas. Metas LCP ≤2.5s, INP ≤200ms, CLS ≤0.1; medir após publicação.

## 11. Integração Tailwind v4 (exemplo)
```css
@import 'tailwindcss';
/* Carregar tokens CSS da seção 3 na mesma cadeia de estilos. */
@theme inline {
  --color-brand-black: var(--brand-black);
  --color-brand-ivory: var(--brand-ivory);
  --color-brand-graphite: var(--brand-graphite);
  --color-brand-stone: var(--brand-stone);
  --color-brand-accent: var(--brand-accent);
  --font-sans: var(--font-body);
}
@layer base {
  body { background: var(--color-background); color: var(--color-foreground); font-family: var(--font-body); line-height: var(--leading-body); }
  h1,h2,h3,h4 { font-family: var(--font-heading); font-weight: 700; line-height: var(--leading-heading); letter-spacing: var(--tracking-heading); }
  h1 { font-weight: 800; }
  ::selection { background: var(--brand-accent); color: white; }
  :focus-visible { outline: 2px solid currentColor; outline-offset: 4px; }
}
@layer components {
  .container-brand { width: 100%; max-width: var(--container-max); margin-inline: auto; padding-inline: var(--page-gutter); }
  .section-spacing { padding-block: var(--section-padding); }
  .editorial-label { font: 500 12px var(--font-body); letter-spacing: var(--tracking-label); text-transform: uppercase; }
  .heading-display { font-size: var(--heading-display); font-weight: 800; line-height: var(--leading-display); letter-spacing: var(--tracking-display); }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; scroll-behavior: auto !important; }
}
```
Exemplo de fundação, não validado em build. Consolidar tokens semânticos em uma fonte de verdade; verificar integração com shadcn antes de sobrescrever seus tokens.

## 12. Critérios de aceite
- [ ] Paleta, tipografia, logo e hierarquia coerentes.
- [ ] Projetos são protagonistas; sem decoração gratuita.
- [ ] Layout desktop e mobile revisados; sem cortes/overflow.
- [ ] CTA, foco, teclado, contraste e movimento reduzido validados.
- [ ] Assets otimizados; sem erros de console.
- [ ] Componentes reutilizáveis e tokens centralizados.
- [ ] Provas verdadeiras; sem exposição pública do fundador.
