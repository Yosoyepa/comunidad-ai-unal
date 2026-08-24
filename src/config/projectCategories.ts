/**
 * Categorías de la Vitrina de Proyectos y su enrutamiento a canales.
 * Las claves deben coincidir con las opciones del Issue Form
 * `.github/ISSUE_TEMPLATE/postular-proyecto.yml`.
 */
export type CategoryKey =
  | 'llms-agentes'
  | 'vision-multimodal'
  | 'rag-vector'
  | 'finetuning-evals'
  | 'papers'
  | 'herramientas'
  | 'prompts';

export interface CategoryRoute {
  /** Etiqueta legible para embeds y formularios. */
  label: string;
  /** Fragmento del nombre del canal de Discord donde se anuncian las releases. */
  channelFragment: string;
  /** Color del embed de release (hex). */
  color: number;
  /** Pista para el issue form: qué pertenece a esta categoría. */
  hint: string;
}

export const PROJECT_CATEGORIES: Record<CategoryKey, CategoryRoute> = {
  'llms-agentes': {
    label: '🤖 LLMs y Agentes',
    channelFragment: 'llms-y-agentes',
    color: 0x5865f2,
    hint: 'Frameworks de agentes, orquestación, tool-calling, chatbots'
  },
  'vision-multimodal': {
    label: '👁️ Visión y Multimodal',
    channelFragment: 'vision-y-multimodal',
    color: 0xeb459e,
    hint: 'Modelos de visión, generación de imagen/video, audio, multimodal'
  },
  'rag-vector': {
    label: '⚡ RAG y Vector DBs',
    channelFragment: 'rag-y-vector-dbs',
    color: 0xfee75c,
    hint: 'RAG, bases vectoriales, embeddings, búsqueda semántica'
  },
  'finetuning-evals': {
    label: '🛠️ Fine-tuning y Evals',
    channelFragment: 'fine-tuning-y-evals',
    color: 0x57f287,
    hint: 'Fine-tuning, LoRA, benchmarks, evaluación de modelos'
  },
  papers: {
    label: '📚 Papers e Investigación',
    channelFragment: 'papers-y-investigacion',
    color: 0x3498db,
    hint: 'Implementaciones de papers, repos de investigación, datasets'
  },
  herramientas: {
    label: '💡 Herramientas de Desarrollo',
    channelFragment: 'showcase-proyectos',
    color: 0x2563eb,
    hint: 'CLIs, harnesses, librerías, devtools, infra para construir con IA'
  },
  prompts: {
    label: '🧪 Prompts y Experimentos',
    channelFragment: 'prompts-y-experimentos',
    color: 0xe67e22,
    hint: 'Colecciones de prompts, experimentos, demos interactivas'
  }
};
