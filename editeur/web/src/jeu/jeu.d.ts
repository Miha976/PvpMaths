/** Ce que l'aperçu utilise des composants du jeu (Vite charge les vrais fichiers de frontend/src). */
declare module '@jeu/views/components/ChoicePad' {
  export function ChoicePad(p: {
    choices: string[]; onPick: (i: number) => void; disabled?: boolean; picked?: number | null; correct?: number | null;
  }): JSX.Element;
}
declare module '@jeu/views/components/QuestionView' {
  export function QuestionView(p: { question: object; size?: 'normal' | 'compact' | 'muted' }): JSX.Element;
}
declare module '@jeu/views/components/Correction' {
  export function Correction(p: { correct: boolean; expected: string; explanation: string[] }): JSX.Element;
}
declare module '@jeu/views/components/Lagon' {
  export function Maki(p: { className?: string }): JSX.Element;
}
