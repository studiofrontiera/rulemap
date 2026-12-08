import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Strong, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [items, setItems] = useState(null);
  useEffect(() => { invoke('pageContext').then(setItems).catch(() => setItems([])); }, []);
  if (!items) return <Spinner />;
  const open = items.filter((i) => !i.done);
  if (!open.length) return <SectionMessage appearance="success"><Text>No open regulatory changes affect this procedure.</Text></SectionMessage>;
  return (
    <Stack space="space.150">
      <Heading size="small">{`${open.length} open regulatory change${open.length > 1 ? 's' : ''} affect this procedure`}</Heading>
      {open.map((o) => (
        <Stack key={`${o.changeId}-${o.clauseId}`} space="space.050">
          <Inline space="space.100" alignBlock="center">
            <Strong>{o.changeTitle} · {o.ref}</Strong>
            <Lozenge appearance="inprogress">{`${o.issueKey} ${o.status}`}</Lozenge>
            {o.effectiveDate ? <Lozenge appearance="moved">{`from ${o.effectiveDate}`}</Lozenge> : null}
          </Inline>
          <Text>{o.text}</Text>
        </Stack>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
