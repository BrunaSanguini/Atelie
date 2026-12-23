import { Routes } from '@angular/router';
import { Assistant } from './pages/assistant/assistant';
import { BoardPage } from './pages/board/board';
import { CraftForm } from './pages/craft-form/craft-form';
import { Home } from './pages/home/home';
import { Hub } from './pages/hub/hub';
import { Inbox } from './pages/inbox/inbox';
import { Lists } from './pages/lists/lists';
import { Materials } from './pages/materials/materials';
import { NewRecipe } from './pages/new-recipe/new-recipe';
import { Priority } from './pages/priority/priority';
import { Projects } from './pages/projects/projects';
import { Recipe } from './pages/recipe/recipe';
import { Reference } from './pages/reference/reference';
import { Settings } from './pages/settings/settings';

/** Dentro de um artesanato: /a/<id>/… Sem ele, a mesma tela mostra todos */
export const routes: Routes = [
  { path: '', component: Home, title: 'Ateliê' },
  { path: 'projetos', component: Projects, title: 'Receitas' },
  { path: 'prioridade', component: Priority, title: 'Prioridade' },
  { path: 'materiais', component: Materials, title: 'Materiais' },
  { path: 'assistente', component: Assistant, title: 'Assistente' },
  { path: 'organizar', component: Inbox, title: 'Para organizar' },
  { path: 'configuracoes', component: Settings, title: 'Configurações' },
  { path: 'novo-artesanato', component: CraftForm, title: 'Novo artesanato' },
  { path: 'receita/:id', component: Recipe, title: 'Receita' },
  { path: 'a/:craft', component: Hub, title: 'Artesanato' },
  { path: 'a/:craft/editar', component: CraftForm, title: 'Editar artesanato' },
  { path: 'a/:craft/projetos', component: Projects, title: 'Projetos' },
  { path: 'a/:craft/nova-receita', component: NewRecipe, title: 'Nova receita' },
  { path: 'a/:craft/listas', component: Lists, title: 'Listas' },
  { path: 'a/:craft/quadro', component: BoardPage, title: 'Quadro' },
  { path: 'a/:craft/materiais', component: Materials, title: 'Materiais' },
  { path: 'a/:craft/consulta', component: Reference, title: 'Consulta' },
  { path: 'a/:craft/assistente', component: Assistant, title: 'Assistente' },
  { path: '**', redirectTo: '' },
];
