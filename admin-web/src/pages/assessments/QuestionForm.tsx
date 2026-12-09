// Add or edit one question in a window: kind, subject, topic, marking scheme, answer, an
// optional picture and whether students may practise it.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { apiSend } from '../../api/client';
import { useSubjects } from '../../api/queries';
import { Modal, ModalActions } from '../../components/Modal';
import { inputClass, primaryButton, smallButton } from '../../components/styles';
import { showToast } from '../../components/Toaster';
import {
  MARKING_PRESETS,
  QUESTION_TYPES,
  questionResponseSchema,
  questionTypeLabels,
  type Question,
  type QuestionType,
} from '../../contracts';
import { errorText } from '../../lib/errors';
import { AnswerChoices } from './AnswerChoices';
import { QuestionPictureField, type PictureChange } from './QuestionPictureField';

export function QuestionForm(props: {
  initial?: Question;
  onDone: () => void;
  /** Called with a newly written question before the form closes, for example to add it to an assessment. */
  onCreated?: (question: Question) => Promise<unknown>;
  saveLabel?: string;
  /** Title of the window. Defaults to "Add question" or "Edit question". */
  title?: string;
}) {
  const { initial, onDone } = props;
  const queryClient = useQueryClient();
  const { data: subjects } = useSubjects();
  const [type, setType] = useState<QuestionType>(initial?.type ?? 'SINGLE_CHOICE');
  const [text, setText] = useState(initial?.text ?? '');
  const [subjectId, setSubjectId] = useState(initial?.subject?.id ?? '');
  const [points, setPoints] = useState(String(initial?.points ?? 1));
  const [negativePoints, setNegativePoints] = useState(String(initial?.negativePoints ?? 0));
  const [topic, setTopic] = useState(initial?.topic ?? '');
  const [numericAnswer, setNumericAnswer] = useState(initial?.numericAnswer === null || initial?.numericAnswer === undefined ? '' : String(initial.numericAnswer));
  const [tolerance, setTolerance] = useState(String(initial?.tolerance ?? 0));
  const [practice, setPractice] = useState(initial?.practice ?? false);
  const [picture, setPicture] = useState<PictureChange>({ kind: 'keep' });
  const preset = MARKING_PRESETS.find((item) => String(item.points) === points && String(item.negativePoints) === negativePoints)?.id ?? '';
  const isChoice = type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE';
  const [options, setOptions] = useState<string[]>(() =>
    initial && initial.type !== 'TRUE_FALSE' && initial.options.length > 0
      ? initial.options.map((option) => option.text)
      : ['', ''],
  );
  const [correct, setCorrect] = useState<number[]>(() =>
    initial ? initial.options.flatMap((option, index) => (initial.correct.includes(option.id) ? [index] : [])) : [],
  );

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        type,
        text,
        subjectId: subjectId || null,
        points: Number(points),
        negativePoints: Number(negativePoints || 0),
        topic: topic.trim(),
        ...(isChoice ? { options, correct } : type === 'TRUE_FALSE' ? { correct } : {}),
        ...(type === 'NUMERIC' ? { numericAnswer: Number(numericAnswer.replace(',', '.')), tolerance: Number(tolerance || 0) } : {}),
        practice,
      };
      const saved = initial
        ? await apiSend('PATCH', `/questions/${initial.id}`, body, questionResponseSchema)
        : await apiSend('POST', '/questions', body, questionResponseSchema);
      // The picture goes up once the question exists: the body of that request is the image.
      let question = saved.data;
      if (picture.kind === 'new') {
        question = (await apiSend('PUT', `/questions/${question.id}/image`, picture.file, questionResponseSchema)).data;
      } else if (picture.kind === 'remove' && question.image) {
        question = (await apiSend('DELETE', `/questions/${question.id}/image`, undefined, questionResponseSchema)).data;
      }
      if (!initial) await props.onCreated?.(question);
    },
    onSuccess: async () => {
      showToast(initial ? 'Question saved' : 'Question added');
      await queryClient.invalidateQueries({ queryKey: ['questions'] });
      onDone();
    },
  });

  function changeType(next: QuestionType) {
    setType(next);
    setCorrect([]);
  }
  function toggleCorrect(index: number) {
    if (type === 'MULTIPLE_CHOICE') {
      setCorrect(correct.includes(index) ? correct.filter((item) => item !== index) : [...correct, index]);
    } else {
      setCorrect([index]);
    }
  }
  function removeOption(index: number) {
    setOptions(options.filter((_, position) => position !== index));
    setCorrect(correct.filter((item) => item !== index).map((item) => (item > index ? item - 1 : item)));
  }
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Modal
      title={props.title ?? (initial ? 'Edit question' : 'Add question')}
      onClose={onDone}
      busy={save.isPending}
      size="lg"
    >
    <form onSubmit={onSubmit} aria-label={initial ? 'Edit question' : 'Add question'}>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium text-ink">
          Kind of question
          <select value={type} onChange={(event) => changeType(event.target.value as QuestionType)} className={inputClass}>
            {QUESTION_TYPES.map((value) => (
              <option key={value} value={value}>
                {questionTypeLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          Subject <span className="font-normal text-muted">(optional)</span>
          <select value={subjectId} onChange={(event) => setSubjectId(event.target.value)} className={inputClass}>
            <option value="">No subject</option>
            {subjects?.rows.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          Topic <span className="font-normal text-muted">(for topic analysis)</span>
          <input
            maxLength={80}
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="For example Thermodynamics"
            className={inputClass}
          />
        </label>
      </div>
      <div className="mt-4 grid gap-4 rounded-xl bg-canvas p-4 sm:grid-cols-3">
        <label className="block text-sm font-medium text-ink">
          Marking scheme
          <select
            value={preset}
            onChange={(event) => {
              const chosen = MARKING_PRESETS.find((item) => item.id === event.target.value);
              if (chosen) {
                setPoints(String(chosen.points));
                setNegativePoints(String(chosen.negativePoints));
              }
            }}
            className={inputClass}
          >
            <option value="">Custom</option>
            {MARKING_PRESETS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          Marks if right
          <input
            type="number"
            min={1}
            max={100}
            required
            value={points}
            onChange={(event) => setPoints(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          Marks off if wrong
          <input
            type="number"
            min={0}
            max={100}
            required
            value={negativePoints}
            onChange={(event) => setNegativePoints(event.target.value)}
            className={inputClass}
          />
          <span className="mt-1 block text-xs font-normal text-muted">
            {type === 'SHORT_TEXT' ? 'Not used: a teacher marks written answers.' : 'A blank answer never loses marks.'}
          </span>
        </label>
      </div>
      <label className="mt-4 block text-sm font-medium text-ink">
        Question
        <textarea
          required
          rows={3}
          maxLength={4000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={inputClass}
        />
      </label>

      {type === 'NUMERIC' && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-ink">
            Correct answer
            <input
              required
              inputMode="decimal"
              value={numericAnswer}
              onChange={(event) => setNumericAnswer(event.target.value)}
              placeholder="For example 9.8"
              className={inputClass}
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            Allowed margin <span className="font-normal text-muted">(0: exact)</span>
            <input
              type="number"
              min={0}
              step="any"
              value={tolerance}
              onChange={(event) => setTolerance(event.target.value)}
              className={inputClass}
            />
            <span className="mt-1 block text-xs font-normal text-muted">
              For example 0.05 accepts 9.75 to 9.85 when the answer is 9.8.
            </span>
          </label>
        </div>
      )}

      <QuestionPictureField current={initial?.image ?? null} change={picture} onChange={setPicture} />

      {type !== 'SHORT_TEXT' && type !== 'NUMERIC' && (
        <AnswerChoices
          type={type}
          options={options}
          setOptions={setOptions}
          correct={correct}
          toggleCorrect={toggleCorrect}
          removeOption={removeOption}
        />
      )}

      <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-line p-3 text-sm text-ink">
        <input
          type="checkbox"
          checked={practice}
          onChange={(event) => setPractice(event.target.checked)}
          className="mt-0.5 h-4 w-4 accent-primary"
        />
        <span>
          <span className="font-medium">Students may practise this question</span>
          <span className="mt-0.5 block text-xs text-muted">
            {type === 'SHORT_TEXT'
              ? 'Written answers need a teacher, so they are never shown in practice.'
              : 'They see the right answer as soon as they answer. Leave this off for questions in a test that has not been held yet.'}
          </span>
        </span>
      </label>

      {save.isError && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      <ModalActions>
        <button type="button" onClick={onDone} disabled={save.isPending} className={smallButton}>
          Cancel
        </button>
        <button type="submit" disabled={save.isPending} className={primaryButton}>
          {save.isPending ? 'Saving…' : (props.saveLabel ?? 'Save question')}
        </button>
      </ModalActions>
    </form>
    </Modal>
  );
}
