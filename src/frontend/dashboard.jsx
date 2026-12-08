import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DatePicker, DynamicTable, Heading, Inline, Label, Link, Lozenge, ProgressBar,
  SectionMessage, Select, Spinner, Stack, Strong, Tab, TabList, TabPanel, Tabs, Text, TextArea, Textfield, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { SAMPLE } from '../demo/sample';

const card = xcss({ padding: 'space.200', borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius' });
const conf = { high: 'success', medium: 'inprogress', low: 'default' };

function Review({ change, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  const setPage = async (clauseId, pageId, status) => {
    onChange(await invoke('setDecision', { changeId: change.id, clauseId, pageId, status }));
  };
  const create = async () => {
    setBusy(true); setError(null);
    try {
      const r = await invoke('createTasks', { changeId: change.id });
      setCreated(r.created); onChange(r.change);
    } catch (e) { setError(e.message || String(e)); }
    setBusy(false);
  };

  const rows = change.clauses.map((c) => {
    const d = change.decisions[c.id] || {};
    const options = [
      ...c.matches.map((m) => ({ label: `${m.title} (${m.confidence})`, value: m.pageId })),
      { label: 'Coverage gap: new procedure needed', value: '__gap' },
      { label: 'Not applicable (dismiss)', value: '__dismiss' },
    ];
    const value = d.status === 'dismissed' ? '__dismiss' : d.pageId || '__gap';
    const sel = c.matches.find((m) => m.pageId === d.pageId);
    return {
      key: c.id,
      cells: [
        { key: 'ref', content: <Strong>{c.ref}</Strong> },
        { key: 'text', content: <Stack space="space.050"><Text>{c.text}</Text>{c.deadlines.length ? <Inline space="space.050">{c.deadlines.map((x) => <Lozenge key={x} appearance="moved">{x}</Lozenge>)}</Inline> : null}</Stack> },
        {
          key: 'proc',
          content: d.issueKey ? (
            <Stack space="space.050"><Lozenge appearance="success">Task {d.issueKey}</Lozenge>{sel ? <Text>{sel.title}</Text> : <Text>Coverage gap</Text>}</Stack>
          ) : (
            <Stack space="space.050">
              <Select
                options={options}
                value={options.find((o) => o.value === value)}
                onChange={(o) => setPage(c.id, o.value.startsWith('__') ? null : o.value, o.value === '__dismiss' ? 'dismissed' : o.value === '__gap' ? 'gap' : 'proposed')}
              />
              {sel ? <Inline space="space.050"><Lozenge appearance={conf[sel.confidence]}>{sel.confidence}</Lozenge><Text size="small">matched: {sel.matchedTerms.join(', ')}</Text></Inline> : null}
              {sel && sel.passage ? <Text size="small">“{sel.passage}”</Text> : null}
              {value === '__gap' ? <Lozenge appearance="removed">Coverage gap</Lozenge> : null}
            </Stack>
          ),
        },
      ],
    };
  });

  const pending = change.clauses.filter((c) => { const d = change.decisions[c.id] || {}; return !d.issueKey && d.status !== 'dismissed'; }).length;
  const gaps = change.clauses.filter((c) => (change.decisions[c.id] || {}).status === 'gap').length;
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center" spread="space-between">
        <Stack space="space.050">
          <Heading size="medium">{change.title}</Heading>
          <Text>{change.clauses.length} obligations · {change.procedureCount} procedures scanned · {gaps} coverage gaps{change.effectiveDate ? ` · applies from ${change.effectiveDate}` : ''}</Text>
        </Stack>
        <Button appearance="primary" isDisabled={!pending || busy} onClick={create}>{busy ? 'Creating…' : `Create ${pending} Jira task${pending === 1 ? '' : 's'}`}</Button>
      </Inline>
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      {created && created.length ? (
        <SectionMessage appearance="success" title={`${created.length} tasks created`}>
          <Text>{created.map((c) => `${c.issueKey} (${c.clause} → ${c.procedure})`).join(' · ')}</Text>
          <Text>Each affected procedure in Confluence now shows the open obligation in its byline.</Text>
        </SectionMessage>
      ) : null}
      <DynamicTable
        head={{ cells: [{ key: 'ref', content: 'Clause' }, { key: 'text', content: 'Obligation' }, { key: 'proc', content: 'Affected procedure' }] }}
        rows={rows}
      />
    </Stack>
  );
}

function NewChange({ onCreated }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async () => {
    setBusy(true); setError(null);
    try { onCreated(await invoke('analyze', { title, text, effectiveDate: date || undefined })); }
    catch (e) { setError(e.message || String(e)); }
    setBusy(false);
  };
  return (
    <Stack space="space.150">
      <Text>Paste a new regulation, standard, audit finding or policy change. RuleMap splits it into obligations, scans your procedure library in Confluence and shows exactly which procedures must change, and where.</Text>
      <Label labelFor="t">Title</Label>
      <Textfield id="t" placeholder="EUDR 2023/1115 readiness" value={title} onChange={(e) => setTitle(e.target.value)} />
      <Label labelFor="d">Applies from (optional)</Label>
      <DatePicker id="d" value={date} placeholder="YYYY-MM-DD (inferred from the text if empty)" dateFormat="YYYY-MM-DD" onChange={(v) => setDate(v)} />
      <Label labelFor="x">Rule text</Label>
      <TextArea id="x" minimumRows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="1. Operators shall …" />
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      <Inline space="space.100">
        <Button appearance="primary" isDisabled={busy || text.length < 40} onClick={run}>{busy ? 'Mapping…' : 'Map impact'}</Button>
        <Button appearance="subtle" isDisabled={busy} onClick={() => { setTitle(SAMPLE.title); setText(SAMPLE.text); }}>Load sample: EUDR for coffee importers</Button>
      </Inline>
    </Stack>
  );
}

function Changes({ list, onOpen, onDelete }) {
  if (!list) return <Spinner />;
  if (!list.length) return <Text>No rule changes yet. Map your first one in the “New change” tab.</Text>;
  return (
    <Stack space="space.150">
      {list.map((c) => (
        <Box key={c.id} xcss={card}>
          <Stack space="space.100">
            <Inline spread="space-between" alignBlock="center">
              <Heading size="small">{c.title}</Heading>
              <Inline space="space.100">
                {c.daysLeft !== null ? <Lozenge appearance={c.daysLeft < 30 ? 'removed' : 'inprogress'}>{c.daysLeft >= 0 ? `${c.daysLeft} days left` : 'in force'}</Lozenge> : null}
                <Button onClick={() => onOpen(c.id)}>Open</Button>
                <Button appearance="subtle" onClick={() => onDelete(c.id)}>Delete</Button>
              </Inline>
            </Inline>
            <ProgressBar value={c.readiness / 100} appearance={c.readiness === 100 ? 'success' : 'default'} />
            <Text>Readiness {c.readiness}% · {c.clauses} obligations · {c.tasks} tasks · {c.done} done · {c.gaps} unassigned gaps</Text>
            {c.issues.length ? <Inline space="space.050">{c.issues.map((i) => <Lozenge key={i.key} appearance={i.status.toLowerCase() === 'done' ? 'success' : 'default'}>{`${i.key} ${i.status}`}</Lozenge>)}</Inline> : null}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

function Settings() {
  const [s, setS] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { invoke('getSettings').then(setS); }, []);
  if (!s) return <Spinner />;
  return (
    <Stack space="space.150">
      <Label labelFor="sp">Confluence space with procedures (space key)</Label>
      <Textfield id="sp" value={s.spaceKey} onChange={(e) => setS({ ...s, spaceKey: e.target.value })} />
      <Label labelFor="pk">Jira project for remediation tasks (project key)</Label>
      <Textfield id="pk" value={s.projectKey} onChange={(e) => setS({ ...s, projectKey: e.target.value })} />
      <Label labelFor="it">Issue type</Label>
      <Textfield id="it" value={s.issueType} onChange={(e) => setS({ ...s, issueType: e.target.value })} />
      <Inline space="space.100" alignBlock="center"><Button appearance="primary" onClick={async () => { setS(await invoke('saveSettings', s)); setSaved(true); }}>Save</Button>{saved ? <Lozenge appearance="success">Saved</Lozenge> : null}</Inline>
      <SectionMessage appearance="information"><Text>RuleMap runs entirely on Atlassian: analysis happens inside Forge functions and data is kept in Forge storage. Nothing is sent outside your site.</Text></SectionMessage>
    </Stack>
  );
}

const App = () => {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState(0);
  const refresh = () => invoke('listChanges').then(setList);
  useEffect(() => { refresh(); }, []);
  const openChange = async (id) => { setOpen(await invoke('getChange', { id })); setTab(2); };
  return (
    <Stack space="space.200">
      <Stack space="space.050">
        <Heading size="large">RuleMap</Heading>
        <Text>From new regulation to updated procedures, with nothing missed before the deadline.</Text>
      </Stack>
      <Tabs id="rm" selected={tab} onChange={(i) => setTab(i)}>
        <TabList>
          <Tab>Changes</Tab>
          <Tab>New change</Tab>
          <Tab>Impact map</Tab>
          <Tab>Settings</Tab>
        </TabList>
        <TabPanel><Box padding="space.200"><Changes list={list} onOpen={openChange} onDelete={async (id) => { await invoke('deleteChange', { id }); refresh(); }} /></Box></TabPanel>
        <TabPanel><Box padding="space.200"><NewChange onCreated={(c) => { setOpen(c); setTab(2); refresh(); }} /></Box></TabPanel>
        <TabPanel><Box padding="space.200">{open ? <Review change={open} onChange={(c) => { setOpen(c); refresh(); }} /> : <Text>Open a change from the list or map a new one.</Text>}</Box></TabPanel>
        <TabPanel><Box padding="space.200"><Settings /></Box></TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
