/** Copy shared by the HMIS tabs' empty states. */
export const hmisEmptyDocumentsCopy = {
  title: 'No documents yet',
  body: 'After you upload a document, it will appear here along with its folder.',
} as const;

export const hmisEmptyLocationsCopy = {
  title: 'No locations yet',
  body: 'Locations you add to an interaction will appear here.',
} as const;

export function getHmisEmptyInteractionsCopy(isLinked: boolean) {
  return isLinked
    ? {
        title: 'No notes yet',
        body: 'Add a note and it will appear here.',
      }
    : {
        title: 'Clarity link missing',
        body: 'This client is not linked to Clarity, so its notes cannot be shown.',
      };
}

export const hmisEmptyHistoryCopy = {
  title: 'No history yet',
  body: 'Changes and services recorded in Clarity will appear here.',
} as const;

export const hmisEmptyProgramsCopy = {
  title: 'No programs yet',
  body: 'Program enrollments from Clarity will appear here.',
} as const;
