#!/usr/bin/env node
// Fetches public GitHub data used by the profile cards. Without a token it
// prints a note and exits 0, so render.mjs can fall back to sample data.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const config = JSON.parse(await fs.readFile(path.join(here, 'config.json'), 'utf8'))
const outFile = path.join(here, 'data', 'github.json')

const token = process.env.GITHUB_TOKEN
if (!token) {
  console.log('GITHUB_TOKEN is not set — skipping fetch; cards will use sample data.')
  process.exit(0)
}

const query = `
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    createdAt
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, orderBy: {field: STARGAZERS, direction: DESC}) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 20) { edges { size node { name } } }
      }
    }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date weekday contributionCount } }
      }
    }
  }
}`

const to = new Date()
const from = new Date(to.getTime() - 364 * 24 * 60 * 60 * 1000)

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': config.username,
  },
  body: JSON.stringify({
    query,
    variables: { login: config.username, from: from.toISOString(), to: to.toISOString() },
  }),
})

if (!res.ok) {
  console.error(`GitHub GraphQL request failed: ${res.status} ${res.statusText}`)
  process.exit(1)
}
const body = await res.json()
if (body.errors?.length) {
  console.error('GitHub GraphQL errors:', body.errors.map((e) => e.message).join('; '))
  process.exit(1)
}
const user = body.data?.user
if (!user) {
  console.error(`GitHub user not found: ${config.username}`)
  process.exit(1)
}

const repos = user.repositories.nodes ?? []
const langSizes = new Map()
for (const repo of repos) {
  for (const edge of repo.languages?.edges ?? []) {
    const name = edge.node.name
    langSizes.set(name, (langSizes.get(name) ?? 0) + edge.size)
  }
}

const days = []
for (const week of user.contributionsCollection.contributionCalendar.weeks ?? []) {
  for (const day of week.contributionDays ?? []) {
    days.push({ date: day.date, weekday: day.weekday, count: day.contributionCount })
  }
}
days.sort((a, b) => a.date.localeCompare(b.date))

const data = {
  username: config.username,
  fetchedAt: new Date().toISOString(),
  stats: {
    commits: user.contributionsCollection.totalCommitContributions,
    prs: user.contributionsCollection.totalPullRequestContributions,
    issues: user.contributionsCollection.totalIssueContributions,
    stars: repos.reduce((sum, repo) => sum + (repo.stargazerCount ?? 0), 0),
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount,
  },
  repositories: repos.map((repo) => ({ name: repo.name, stars: repo.stargazerCount ?? 0 })),
  languages: [...langSizes.entries()]
    .map(([name, size]) => ({ name, size }))
    .sort((a, b) => b.size - a.size),
  calendar: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    days,
  },
}

await fs.mkdir(path.dirname(outFile), { recursive: true })
await fs.writeFile(outFile, JSON.stringify(data, null, 2) + '\n')
console.log(
  `Fetched ${data.username}: ${data.stats.commits} commits, ${days.length} days, ${data.languages.length} languages -> ${path.relative(process.cwd(), outFile)}`,
)
