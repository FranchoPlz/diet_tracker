import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ExerciseEditorModal from './ExerciseEditorModal.svelte';

const draft = (exercise: string) => ({ exercise, type: 'strength' as const, series: '3', repetitions: '', duration: '', details: '', notes: '' });

describe('ExerciseEditorModal', () => {
  afterEach(cleanup);

  it.each(['', '   '])('cannot save an exercise without a name (%j) and says why', async (name) => {
    const onSave = vi.fn();
    render(ExerciseEditorModal, { editing: false, draft: draft(name), onSave, onClose: vi.fn() });
    const save = screen.getByRole('button', { name: 'Añadir ejercicio' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(screen.getByText('Escribe un nombre para poder guardarlo.')).toBeTruthy();
  });

  it('saves once it has a name', async () => {
    const onSave = vi.fn();
    render(ExerciseEditorModal, { editing: false, draft: draft('Curl'), onSave, onClose: vi.fn() });
    await fireEvent.click(screen.getByRole('button', { name: 'Añadir ejercicio' }));
    expect(onSave).toHaveBeenCalledOnce();
  });
});
