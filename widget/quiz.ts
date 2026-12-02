// The quiz view of the in-chat widget (quiz_me). One question at a time; the results go back to the chat
// only when the user presses the button. All text comes from the chat model, so it is set as text, never HTML.
export type Quiz = {
  title?: string;
  questions: Array<{ question: string; options: string[]; correctIndex: number; explanation: string }>;
};

type Hooks = {
  setCounter: (text: string) => void;
  resized: () => void;
  /** Sends a user message into the chat. Absent when the host cannot receive one. */
  send?: (text: string) => Promise<boolean>;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function resultsMessage(quiz: Quiz, answers: number[]): string {
  const wrong = quiz.questions.flatMap((q, i) =>
    answers[i] === q.correctIndex
      ? []
      : [`- "${q.question}" I answered "${q.options[answers[i]]}"; the right answer is "${q.options[q.correctIndex]}".`]
  );
  const score = `My quiz results for "${quiz.title || 'the quiz'}": ${quiz.questions.length - wrong.length}/${quiz.questions.length}.`;
  return wrong.length ? `${score}\n${wrong.join('\n')}\nPlease help me with what I got wrong.` : `${score} All correct.`;
}

export function renderQuiz(root: HTMLElement, quiz: Quiz, hooks: Hooks) {
  const answers: number[] = [];
  const total = quiz.questions.length;

  const question = (i: number) => {
    const q = quiz.questions[i];
    hooks.setCounter(`${i + 1} / ${total}`);
    const heading = el('p', 'q', q.question);
    heading.dir = 'auto';
    const note = el('p', 'note');
    note.setAttribute('aria-live', 'polite');
    const next = el('button', 'primary', i + 1 < total ? 'Next question' : 'See my score');
    next.hidden = true;
    next.onclick = () => (i + 1 < total ? question(i + 1) : score());
    const options = q.options.map((text, k) => {
      const b = el('button', 'option', text);
      b.dir = 'auto';
      b.onclick = () => {
        answers[i] = k;
        options.forEach((o, n) => {
          o.disabled = true;
          if (n === q.correctIndex) o.classList.add('right');
        });
        if (k !== q.correctIndex) b.classList.add('wrong');
        note.textContent = `${k === q.correctIndex ? 'Correct.' : 'Not quite.'} ${q.explanation}`;
        next.hidden = false;
        hooks.resized();
      };
      return b;
    });
    root.replaceChildren(heading, ...options, note, next);
    hooks.resized();
  };

  const score = () => {
    const right = quiz.questions.filter((q, i) => answers[i] === q.correctIndex).length;
    hooks.setCounter('Done');
    const retry = el('button', '', 'Try again');
    retry.onclick = () => {
      answers.length = 0;
      question(0);
    };
    const row = el('div', 'row');
    row.append(retry);
    const send = hooks.send;
    if (send) {
      const b = el('button', 'primary', 'Send my results');
      b.onclick = async () => {
        b.disabled = true;
        const ok = await send(resultsMessage(quiz, answers));
        b.textContent = ok ? 'Sent' : 'Could not send';
        b.disabled = ok;
      };
      row.append(b);
    }
    root.replaceChildren(el('p', 'score', `${right} / ${total}`), el('p', 'note', right === total ? 'All correct.' : 'Go over the ones you missed.'), row);
    hooks.resized();
  };

  question(0);
}
