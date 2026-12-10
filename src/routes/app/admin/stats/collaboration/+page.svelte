<script lang="ts">
  import BarsLine from '$lib/components/admin/BarsLine.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';
  import { CollabMetric, CollabSection } from '$lib/admin/collab-metrics';
  import type { Collab } from '$lib/server/admin/stats-collab';

  let { data } = $props();

  type Chart = { metric: CollabMetric; title: string; note: string };
  type Section = { id: CollabSection; title: string; charts: Chart[]; tiles: (collab: Collab) => { value: string | number; label: string }[] };

  const NONE = '-';
  const show = (value: number | null, unit = '') => (value === null ? NONE : `${value}${unit}`);

  const SECTIONS: Section[] = [
    {
      id: CollabSection.Invites,
      title: 'Team invites',
      charts: [
        { metric: CollabMetric.InvitesEmail, title: 'Invites sent by email', note: 'Email invites created. A revoked invite is deleted, so it is not counted.' },
        { metric: CollabMetric.InvitesLink, title: 'Invite links created', note: 'Team invite links created.' },
        { metric: CollabMetric.InvitesAccepted, title: 'Email invites accepted', note: 'By the day of acceptance. Link joins are not recorded.' },
        { metric: CollabMetric.InvitesActive, title: 'Accepted invites who are still team members', note: 'Accepted email invites whose address matches a current member of that team.' }
      ],
      tiles: (collab) => [
        { value: collab.series[CollabMetric.InvitesEmail].inRange, label: 'Email invites sent' },
        { value: collab.series[CollabMetric.InvitesLink].inRange, label: 'Invite links created' },
        { value: collab.series[CollabMetric.InvitesAccepted].inRange, label: 'Accepted' },
        { value: show(collab.figures.inviteAcceptance, '%'), label: 'Acceptance of invites sent in range' },
        { value: collab.figures.invitesPending, label: 'Pending now' }
      ]
    },
    {
      id: CollabSection.Shares,
      title: 'Live share links',
      charts: [
        { metric: CollabMetric.Shares, title: 'Share links created', note: 'Relay sessions started.' },
        { metric: CollabMetric.SharesLink, title: 'Anyone with the link', note: 'Visibility link.' },
        { metric: CollabMetric.SharesOrg, title: 'Collaborators only', note: 'Visibility org.' },
        { metric: CollabMetric.SharesCloud, title: 'From Cloud', note: 'Sessions of a Cloud team project.' },
        { metric: CollabMetric.SharesEditor, title: 'From the editor', note: 'Every other session: extension, npx or desktop.' }
      ],
      tiles: (collab) => [
        { value: collab.series[CollabMetric.Shares].inRange, label: 'Share links created' },
        { value: collab.series[CollabMetric.SharesLink].inRange, label: 'Anyone with the link' },
        { value: collab.series[CollabMetric.SharesOrg].inRange, label: 'Collaborators only' },
        { value: collab.series[CollabMetric.SharesCloud].inRange, label: 'From Cloud' }
      ]
    },
    {
      id: CollabSection.Visitors,
      title: 'Visitors of shared projects',
      charts: [
        { metric: CollabMetric.Visitors, title: 'Unique signed-in visitors', note: 'Each person once, on the day of their first join. The host is not a visitor.' },
        { metric: CollabMetric.VisitsViewer, title: 'Opened as viewer', note: 'Joins with the viewer role.' },
        { metric: CollabMetric.VisitsEditor, title: 'Opened as editor', note: 'Joins with the editor role.' },
        { metric: CollabMetric.Promotions, title: 'Promoted to editor', note: 'Inferred: an editor in a session opened for viewers.' }
      ],
      tiles: (collab) => [
        { value: collab.series[CollabMetric.Visitors].inRange, label: 'Unique visitors' },
        { value: collab.series[CollabMetric.VisitsViewer].inRange, label: 'Viewer joins' },
        { value: collab.series[CollabMetric.VisitsEditor].inRange, label: 'Editor joins' },
        { value: collab.series[CollabMetric.Promotions].inRange, label: 'Promoted to editor' },
        { value: show(collab.figures.visitsPerSession), label: 'Visits per visited session' }
      ]
    },
    {
      id: CollabSection.Collaboration,
      title: 'Real collaboration',
      charts: [{ metric: CollabMetric.Collaborations, title: 'Sessions with someone else in', note: 'Sessions where at least one person other than the host joined, by start day.' }],
      tiles: (collab) => [
        { value: collab.series[CollabMetric.Collaborations].inRange, label: 'Sessions with someone else' },
        { value: show(collab.figures.avgParticipants), label: 'People per session, host included' },
        { value: show(collab.figures.medianMinutes, ' min'), label: 'Median session length' }
      ]
    },
    {
      id: CollabSection.Virality,
      title: 'Virality',
      charts: [{ metric: CollabMetric.SignedUpToJoin, title: 'Signed up to join a share', note: 'Visitors whose account was created less than a day before they joined. A proxy for guests who made an account.' }],
      tiles: (collab) => [{ value: collab.series[CollabMetric.SignedUpToJoin].inRange, label: 'Signed up to join' }]
    },
    {
      id: CollabSection.Comments,
      title: 'Comments',
      charts: [{ metric: CollabMetric.Comments, title: 'Comments added in shared sessions', note: 'Comments and replies.' }],
      tiles: (collab) => [{ value: collab.series[CollabMetric.Comments].inRange, label: 'Comments added' }]
    }
  ];
</script>

{#await data.collab}
  <p class="empty">Reading the share data...</p>
{:then collab}
  {#if collab}
    {#each SECTIONS as section (section.id)}
      <h2>{section.title}</h2>
      <div class="tiles">
        {#each section.tiles(collab) as tile (tile.label)}
          <Tile value={tile.value} label={tile.label} />
        {/each}
      </div>

      <div class="charts">
        {#each section.charts as chart (chart.metric)}
          {@const item = collab.series[chart.metric]}
          <section>
            <h3>{chart.title}</h3>
            <BarsLine points={item.series.map((point) => ({ day: point.day, value: point.count, total: point.total }))} label="{chart.title} per day and cumulative" />
            <p class="note">{item.inRange} in this range, {item.ever} ever. {chart.note}</p>
          </section>
        {/each}
      </div>

      {#if collab.notTracked.some((item) => item.section === section.id)}
        <ul class="untracked">
          {#each collab.notTracked.filter((item) => item.section === section.id) as item (item.label)}
            <li class="empty"><strong>Not tracked yet: {item.label}</strong><br />{item.event}</li>
          {/each}
        </ul>
      {/if}
    {/each}
  {:else}
    <p class="empty">Couldn't load the collaboration metrics.</p>
  {/if}
{/await}

<style>
  div.tiles {
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  }

  .charts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
    gap: 20px;
    margin-bottom: 20px;
  }

  h3 {
    margin: 0 0 10px;
    font-size: 15px;
    font-weight: var(--sx-w-body);
    color: var(--sx-ink);
  }

  .untracked {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0 0 36px;
    padding: 0;
    list-style: none;
  }
</style>
