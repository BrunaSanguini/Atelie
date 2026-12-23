import type { Project } from '../../../shared/models';
import { newId } from './text';

export function newProject(craftId: string, patch: Partial<Project> = {}): Project {
  return {
    id: newId(),
    craftId,
    name: '',
    recipe: '',
    designer: '',
    cat: 'Outro',
    kind: 'Outro',
    pattern: '',
    status: 'Quero fazer',
    disliked: false,
    own: 'Tenho',
    due: '',
    mats: [],
    spent: false,
    details: {},
    sizes: [],
    photos: [],
    files: [],
    steps: [],
    row: 0,
    rows: 0,
    colors: [],
    notes: '',
    ...patch,
  };
}

/** "Falta comprar a receita e 2 materiais" */
export function pendingText(project: Project, missing: number | null): string {
  const parts = [
    project.own === 'Comprar'
      ? 'comprar a receita'
      : project.own === 'Baixar grátis'
        ? 'baixar a receita'
        : '',
    missing === null
      ? 'definir os materiais'
      : missing === 1
        ? '1 material'
        : missing
          ? `${missing} materiais`
          : '',
  ].filter(Boolean);
  if (!parts.length) return '';
  return (project.own === 'Tenho' && (missing ?? 0) > 1 ? 'Faltam ' : 'Falta ') + parts.join(' e ');
}

export function startedText(project: Project, missing: number | null): string {
  const lack = !missing
    ? ''
    : missing === 1
      ? ' Ainda falta 1 material.'
      : ` Ainda faltam ${missing} materiais.`;
  return `${project.name} está em andamento.${lack}`;
}
