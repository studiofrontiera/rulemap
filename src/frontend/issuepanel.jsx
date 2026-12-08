import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Inline, Link, Lozenge, ProgressBar, SectionMessage, Spinner, Stack, Strong, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [ctx, setCtx] = useState(undefined);
  useEffect(() => { invoke('issueContext').then(setCtx).catch(() => setCtx(null)); }, []);
  if (ctx === undefined) return <Spinner />;
  if (!ctx) return <Text>This issue is not linked to a regulatory change. Map rule changes in the RuleMap app.</Text>;
  const { change, clause, match, summary } = ctx;
  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Heading size="small">{change.title}</Heading>
        {summary.daysLeft !== null ? <Lozenge appearance={summary.daysLeft < 30 ? 'removed' : 'inprogress'}>{summary.daysLeft >= 0 ? `${summary.daysLeft} days left` : 'in force'}</Lozenge> : null}
      </Inline>
      <SectionMessage appearance="discovery" title={`Clause ${clause.ref}`}><Text>{clause.text}</Text></SectionMessage>
      {match ? (
        <Stack space="space.050">
          <Text><Strong>Procedure to update: </Strong>{match.url ? <Link href={match.url} openNewTab>{match.title}</Link> : match.title}</Text>
          {match.passage ? <Text>Passage to review: “{match.passage}”</Text> : null}
        </Stack>
      ) : <SectionMessage appearance="warning"><Text>Coverage gap: no existing procedure covers this obligation.</Text></SectionMessage>}
      <Text>Whole change: {summary.readiness}% ready · {summary.tasks} tasks · {summary.done} done</Text>
      <ProgressBar value={summary.readiness / 100} />
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
