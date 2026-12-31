export const FOLDER_BACK =
  'M3 6.5A2.5 2.5 0 0 1 5.5 4h3.9c.7 0 1.36.28 1.84.76L13.2 6.5H5a2 2 0 0 0-2 2V6.5Z'
const FOLDER_FRONT =
  'M3 8.5A2.5 2.5 0 0 1 5.5 6h12.9c.68 0 1.33.27 1.81.75l.04.04c.48.48.75 1.13.75 1.81V18a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18V8.5Z'

export const orcaProjectMarks = {
  OrcaProject: `${FOLDER_FRONT}M8.6 16.6c1.5-1.8 3.6-2.4 5.7-1.6l1.8-1.2-.4 2.2c.7.6 1.2 1.3 1.5 2.2-1.2-.3-2.4-.2-3.4.5-1.4.9-3.1.7-4.3-.2l-.9.9-1.2-1.3 1.2-1.5Z`,
  OrcaRepository: `${FOLDER_FRONT}M9 10h6v2H9v-2ZM7.5 14h3v4h-3v-4ZM12 14h5v2h-5v-2ZM12 16.6h5V18h-5v-1.4Z`,
  OrcaWorkspace: `${FOLDER_FRONT}M9 10h2.4v8H9v-8ZM12.8 10H18v4.5h-5.2V10ZM12.8 15.6H18V19h-5.2v-3.4Z`,
  OrcaBotFolder: `${FOLDER_FRONT}M8.2 11.6h7.6c.7 0 1.2.5 1.2 1.2v3.4c0 .7-.5 1.2-1.2 1.2H8.2c-.7 0-1.2-.5-1.2-1.2v-3.4c0-.7.5-1.2 1.2-1.2Zm1.6 1.5a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Zm4.4 0a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8ZM12 9.5l-.9-1.4h1.8L12 9.5Z`
} as const
