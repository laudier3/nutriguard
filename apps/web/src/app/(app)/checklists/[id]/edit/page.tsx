// Rota de edição de checklist: o menu "Editar" aponta para /checklists/[id]/edit.
// A página de detalhe ([id]/page.tsx) já é o editor completo (nome, descrição,
// seções, perguntas, tipos e alternativas em rascunho), então a rota /edit
// renderiza o mesmo componente — sem duplicar lógica.
export { default } from '../page';
