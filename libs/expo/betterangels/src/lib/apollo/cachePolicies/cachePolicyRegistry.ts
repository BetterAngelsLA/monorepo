import {
  TCachePolicyConfig,
  assemblePolicyRegistry,
  getQueryPolicyFactory,
} from '@monorepo/apollo';
import {
  ClientProfilesHmisQuery,
  ClientProfilesHmisQueryVariables,
} from '../../ui-components/ClientProfileList/__generated__/ListClientsHmis.generated';
import {
  ClientReferralsQuery,
  ClientReferralsQueryVariables,
} from '../../screens/Client/Referrals/__generated__/Referrals.generated';
import {
  SheltersQuery,
  SheltersQueryVariables,
} from '../../screens/Client/Referrals/__generated__/Shelters.generated';
import {
  FilterClientProfilesQuery,
  FilterClientProfilesQueryVariables,
} from '../../ui-components/Filters/FilterClients/__generated__/filterClientProfiles.generated';
import {
  FilterOrganizationsQuery,
  FilterOrganizationsQueryVariables,
} from '../../ui-components/Filters/FilterOrganizations/__generated__/filterOrganizations.generated';
import {
  FilterUsersQuery,
  FilterUsersQueryVariables,
} from '../../ui-components/Filters/FilterUsers/__generated__/filterUsers.generated';
import {
  InteractionsQuery,
  InteractionsQueryVariables,
} from '../../ui-components/InteractionList/__generated__/Interactions.generated';
import {
  InteractionMapPointsHmisQuery,
  InteractionMapPointsHmisQueryVariables,
} from '../../hooks/interactions/__generated__/interactionMapPointsHmis.generated';
import {
  TasksQuery,
  TasksQueryVariables,
} from '../../ui-components/TaskList/__generated__/Tasks.generated';

const policyFactoryList = [
  getQueryPolicyFactory<
    FilterClientProfilesQuery,
    FilterClientProfilesQueryVariables
  >({
    key: 'clientProfiles',
    entityTypename: 'ClientProfileType',
    cacheKeyVariables: ['filters', 'ordering'] as const,
  }),
  getQueryPolicyFactory<FilterUsersQuery, FilterUsersQueryVariables>({
    key: 'interactionAuthors',
    entityTypename: 'InteractionAuthorType',
    cacheKeyVariables: ['filters', 'ordering'] as const,
  }),
  getQueryPolicyFactory<
    FilterOrganizationsQuery,
    FilterOrganizationsQueryVariables
  >({
    key: 'caseworkerOrganizations',
    entityTypename: 'OrganizationType',
    cacheKeyVariables: ['filters', 'ordering'] as const,
  }),
  getQueryPolicyFactory<TasksQuery, TasksQueryVariables>({
    key: 'tasks',
    entityTypename: 'TaskType',
    cacheKeyVariables: ['filters', 'ordering'] as const,
  }),
  getQueryPolicyFactory<InteractionsQuery, InteractionsQueryVariables>({
    key: 'notes',
    entityTypename: 'NoteType',
    cacheKeyVariables: ['filters', 'ordering'] as const,
  }),
  getQueryPolicyFactory<
    InteractionMapPointsHmisQuery,
    InteractionMapPointsHmisQueryVariables
  >({
    key: 'hmisNotes',
    entityTypename: 'HmisNoteType',
    cacheKeyVariables: ['filters', 'ordering'] as const,
  }),
  getQueryPolicyFactory<
    ClientProfilesHmisQuery,
    ClientProfilesHmisQueryVariables
  >({
    key: 'hmisClientProfiles',
    entityTypename: 'HmisClientProfileType',
    cacheKeyVariables: ['filters', 'ordering'] as const,
  }),
  getQueryPolicyFactory<ClientReferralsQuery, ClientReferralsQueryVariables>({
    key: 'referrals',
    entityTypename: 'ReferralType',
    cacheKeyVariables: ['filters'] as const,
  }),
  getQueryPolicyFactory<SheltersQuery, SheltersQueryVariables>({
    key: 'shelters',
    entityTypename: 'ShelterType',
    cacheKeyVariables: [] as const,
  }),
] as const;

export function createBaApolloCachePolicyRegistry(
  isDevEnv: boolean,
): TCachePolicyConfig {
  return assemblePolicyRegistry(policyFactoryList, {
    isDevEnv: isDevEnv,
  }) satisfies TCachePolicyConfig;
}
