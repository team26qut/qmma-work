import { useEffect, useRef } from 'react';

const SECTIONS = [
    { id: 'overview',        label: 'Overview' },
    { id: 'getting-started', label: 'Getting Started' },
    { id: 'db',              label: 'db()' },
    { id: 'dbMaster',        label: 'dbMaster()' },
    { id: 'select',          label: '↳ select / distinct / as' },
    { id: 'where',           label: '↳ where clauses' },
    { id: 'joins',           label: '↳ joins' },
    { id: 'ordering',        label: '↳ order / group / limit' },
    { id: 'insert',          label: '↳ insert' },
    { id: 'update',          label: '↳ update' },
    { id: 'delete',          label: '↳ delete' },
    { id: 'returning',       label: '↳ returning' },
    { id: 'convenience',     label: '↳ first() / count()' },
    { id: 'raw',             label: '↳ raw()' },
    { id: 'transaction',     label: 'transaction()' },
    { id: 'dbSearch',        label: 'dbSearch()' },
    { id: 'pool',            label: 'Pool Management' },
    { id: 'types',           label: 'Type Handling' },
];

function Code({ children }) {
    return (
        <pre className="docs-code">
            <code>{children}</code>
        </pre>
    );
}

function Method({ sig, returns, desc }) {
    return (
        <div className="docs-method">
            <div className="docs-method-sig">{sig}</div>
            {returns && <div className="docs-method-returns">→ {returns}</div>}
            {desc && <p className="docs-method-desc">{desc}</p>}
        </div>
    );
}

function ParamTable({ rows }) {
    return (
        <table className="docs-table">
            <thead>
                <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
            </thead>
            <tbody>
                {rows.map(([name, type, def, desc]) => (
                    <tr key={name}>
                        <td><code className="docs-inline-code">{name}</code></td>
                        <td><span className="docs-type">{type}</span></td>
                        <td><code className="docs-inline-code">{def}</code></td>
                        <td>{desc}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

export default function Documentation() {
    const activeRef = useRef(null);

    useEffect(() => {
        const links = document.querySelectorAll('.docs-toc-link');
        const sections = document.querySelectorAll('.docs-section');

        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    links.forEach(l => l.classList.remove('active'));
                    const active = document.querySelector(`.docs-toc-link[href="#${entry.target.id}"]`);
                    if (active) active.classList.add('active');
                }
            });
        }, { rootMargin: '-20% 0px -75% 0px' });

        sections.forEach(s => observer.observe(s));
        return () => observer.disconnect();
    }, []);

    const scrollTo = (e, id) => {
        e.preventDefault();
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    return (
        <div className="docs-layout">
            {/* ── Sidebar ── */}
            <aside className="docs-sidebar">
                <div className="docs-toc-label">Contents</div>
                <nav className="docs-toc">
                    {SECTIONS.map(s => (
                        <a
                            key={s.id}
                            href={`#${s.id}`}
                            className={`docs-toc-link${s.label.startsWith('↳') ? ' docs-toc-sub' : ''}`}
                            onClick={e => scrollTo(e, s.id)}
                        >
                            {s.label}
                        </a>
                    ))}
                </nav>
            </aside>

            {/* ── Main ── */}
            <main className="docs-main">

                {/* ─── OVERVIEW ─── */}
                <section id="overview" className="docs-section">
                    <h1 className="docs-h1">RamanSQL ORM</h1>
                    <p className="docs-lead">
                        RamanSQL is the internal query builder powering the QMMA API. It provides a fluent, Knex-style
                        interface over raw MySQL2, with multi-tenant context awareness built in. Every call to{' '}
                        <code className="docs-inline-code">db()</code> automatically resolves the correct database for
                        the active request — you never pass a database name in application code.
                    </p>
                    <div className="docs-callout docs-callout-info">
                        <strong>Not an HTTP endpoint.</strong> This is an internal server-side library. All examples
                        on this page run inside Express route handlers, not from the browser.
                    </div>
                    <h3 className="docs-h3">Key Features</h3>
                    <ul className="docs-list">
                        <li>Tenant-aware via <code className="docs-inline-code">AsyncLocalStorage</code> — zero config per query</li>
                        <li>Fluent builder: <code className="docs-inline-code">select · where · join · orderBy · limit · insert · update · delete</code></li>
                        <li>Auto UUID generation on insert</li>
                        <li>Automatic ISO → MySQL datetime normalisation</li>
                        <li>BINARY(16) UUID ↔ string conversion</li>
                        <li>First-class transaction support</li>
                        <li>Connection pool caching per database</li>
                    </ul>
                </section>

                {/* ─── GETTING STARTED ─── */}
                <section id="getting-started" className="docs-section">
                    <h2 className="docs-h2">Getting Started</h2>
                    <p>Import what you need from <code className="docs-inline-code">coreServices</code> (which re-exports the full databaseService surface):</p>
                    <Code>{`import { db, dbMaster, transaction, dbSearch } from './services/coreServices.js';
// or directly:
import { db, dbMaster, transaction, dbSearch } from './services/databaseService.js';`}</Code>
                    <p>Inside any route handler the tenant context is already set by the auth middleware:</p>
                    <Code>{`router.post('/items', async (req, res) => {
    // context is active — db() knows which database to use
    const items = await db('items').select('*').limit(50);
    res.json({ data: items });
});`}</Code>
                </section>

                {/* ─── DB ─── */}
                <section id="db" className="docs-section">
                    <h2 className="docs-h2">db(tableName)</h2>
                    <Method
                        sig="db(tableName: string): QueryBuilder"
                        returns="QueryBuilder"
                        desc="The primary entry point for all tenant-scoped queries. Resolves the active database from AsyncLocalStorage (set by the auth/context middleware) and returns a fluent QueryBuilder bound to that pool."
                    />
                    <div className="docs-callout docs-callout-warn">
                        Throws <code className="docs-inline-code">Error: db() called without dbName in context</code> if
                        called outside a request context. Use <code className="docs-inline-code">dbMaster()</code> or{' '}
                        <code className="docs-inline-code">tenantExecutor()</code> for scripts and background jobs.
                    </div>
                    <Code>{`// SELECT all rows
const items = await db('items').select('*');

// SELECT specific columns with filter
const user = await db('users')
    .select('id', 'email', 'firstName', 'accessLevel')
    .where('email', email)
    .first();

// INSERT — uuid is auto-generated if omitted
const result = await db('artifacts').insert({
    title:      'Photo 001',
    uploadedBy: userId,
    mimeType:   'image/jpeg'
});
// result → { affectedRows: 1, id: <insertId> }

// UPDATE
await db('artifacts')
    .where('uuid', artifactId)
    .update({ title: 'Updated Title', updatedAt: new Date() });

// DELETE
await db('sessions').where('userId', userId).delete();

// Raw SQL via db()
const rows = await db().raw(
    'SELECT COUNT(*) AS total FROM artifacts WHERE status = ?',
    ['active']
);

// Static raw (no table context needed)
await db.raw('TRUNCATE TABLE temp_imports');`}</Code>
                </section>

                {/* ─── DBMASTER ─── */}
                <section id="dbMaster" className="docs-section">
                    <h2 className="docs-h2">dbMaster(tableName)</h2>
                    <Method
                        sig="dbMaster(tableName: string): QueryBuilder"
                        returns="QueryBuilder"
                        desc="Returns a QueryBuilder bound to the global master database. Bypasses tenant context entirely. Use for system-level tables that are shared across all tenants."
                    />
                    <p>Typical use cases:</p>
                    <ul className="docs-list">
                        <li>Looking up tenants by subdomain</li>
                        <li>Reading global licences or settings</li>
                        <li>Writing to cross-tenant audit tables</li>
                    </ul>
                    <Code>{`// Resolve tenant from subdomain
const tenant = await dbMaster('tenants')
    .where('subdomain', req.subdomain)
    .first();

if (!tenant) return res.status(404).json({ msg: 'Tenant not found' });

// Query global licences
const licences = await dbMaster('licences')
    .where('tenantId', tenant.id)
    .where('active', 1)
    .orderBy('expiresAt', 'desc');`}</Code>
                    <div className="docs-callout docs-callout-info">
                        Always prefer <code className="docs-inline-code">db()</code> for tenant-scoped queries.
                        Only reach for <code className="docs-inline-code">dbMaster()</code> when you explicitly need data
                        that lives outside the tenant database.
                    </div>
                </section>

                {/* ─── SELECT ─── */}
                <section id="select" className="docs-section">
                    <h2 className="docs-h2">select / distinct / as</h2>

                    <h3 className="docs-h3">select(...columns)</h3>
                    <Method sig=".select(...cols: string[]): QueryBuilder" returns="QueryBuilder" />
                    <Code>{`// All columns (default)
db('users').select('*')

// Specific columns
db('users').select('id', 'email', 'firstName', 'lastName')

// Qualified columns (table.column)
db('users').as('u')
    .select('u.id', 'u.email', 'r.name AS roleName')
    .join('roles r', 'u.roleId', 'r.id')`}</Code>

                    <h3 className="docs-h3">distinct(...columns)</h3>
                    <Method sig=".distinct(...cols: string[]): QueryBuilder" returns="QueryBuilder" />
                    <Code>{`// SELECT DISTINCT *
db('categories').distinct()

// SELECT DISTINCT name
db('tags').distinct('name').orderBy('name')`}</Code>

                    <h3 className="docs-h3">as(alias)</h3>
                    <Method sig=".as(alias: string): QueryBuilder" returns="QueryBuilder" desc="Sets an alias for the primary table." />
                    <Code>{`const items = await db('artifacts').as('a')
    .select('a.id', 'a.title', 'u.firstName AS uploaderName')
    .leftJoin('users u', 'a.uploadedBy', 'u.id')
    .where('a.status', 'active');`}</Code>
                </section>

                {/* ─── WHERE ─── */}
                <section id="where" className="docs-section">
                    <h2 className="docs-h2">WHERE clauses</h2>
                    <p>All <code className="docs-inline-code">where*</code> methods return <code className="docs-inline-code">this</code> for chaining.
                    Multiple calls are <code className="docs-inline-code">AND</code>-joined by default.</p>

                    <h3 className="docs-h3">where(field, value) — equality shorthand</h3>
                    <Code>{`db('users').where('status', 'active')
db('users').where('id', userId)
// WHERE \`status\` = 'active' AND \`id\` = ?`}</Code>

                    <h3 className="docs-h3">where(field, operator, value)</h3>
                    <Code>{`db('users').where('accessLevel', '>=', 5)
db('logs').where('createdAt', '>', '2025-01-01')
db('products').where('price', '!=', 0)
// Operators: =  !=  <  <=  >  >=  LIKE  NOT LIKE`}</Code>

                    <h3 className="docs-h3">where(object) — multiple conditions</h3>
                    <Code>{`// All conditions AND-joined
db('users').where({ status: 'active', type: 'admin', verified: 1 })
// WHERE \`status\` = ? AND \`type\` = ? AND \`verified\` = ?

// null → IS NULL
db('users').where({ deletedAt: null })
// WHERE \`deletedAt\` IS NULL

// array → IN (...)
db('items').where({ status: ['active', 'pending'] })
// WHERE \`status\` IN (?, ?)`}</Code>

                    <h3 className="docs-h3">orWhere</h3>
                    <Code>{`const user = await db('users')
    .where('email', email)
    .orWhere('username', username);
// WHERE \`email\` = ? OR \`username\` = ?

// Object form
db('users').orWhere({ email: email, phone: phone })`}</Code>

                    <h3 className="docs-h3">andWhere(callback) — grouped AND block</h3>
                    <Code>{`db('products')
    .where('active', 1)
    .andWhere(qb => {
        qb.where('type', 'digital').orWhere('type', 'physical');
    });
// WHERE \`active\` = 1 AND (\`type\` = 'digital' OR \`type\` = 'physical')`}</Code>

                    <h3 className="docs-h3">whereIn / whereNull / whereNotNull</h3>
                    <Code>{`// IN
db('items').whereIn('status', ['active', 'featured', 'archived'])
// WHERE \`status\` IN (?, ?, ?)

// IS NULL
db('users').whereNull('deletedAt')

// IS NOT NULL
db('users').whereNotNull('verifiedAt')

// OR IS NULL
db('users').whereNotNull('email').orWhereNull('phone')`}</Code>

                    <h3 className="docs-h3">whereLike</h3>
                    <Code>{`// Partial match (you control the wildcards)
db('users').whereLike('email', '%@example.com')
db('items').whereLike('title', '%conservation%')`}</Code>

                    <h3 className="docs-h3">whereRaw / orWhereRaw</h3>
                    <Code>{`db('events').whereRaw('YEAR(createdAt) = ?', [2025])

db('users').whereRaw(
    'role IN (SELECT id FROM roles WHERE name = ?)',
    ['Admin']
)

db('logs')
    .whereRaw('severity >= ?', [3])
    .orWhereRaw('source = ? AND retried = 0', ['external'])`}</Code>

                    <div className="docs-callout docs-callout-info">
                        <strong>UUID columns are handled automatically.</strong> Any column named{' '}
                        <code className="docs-inline-code">uuid</code>, ending in{' '}
                        <code className="docs-inline-code">Id</code>, or ending in{' '}
                        <code className="docs-inline-code">By</code> (e.g. <code className="docs-inline-code">createdBy</code>)
                        will have string UUIDs converted to <code className="docs-inline-code">BINARY(16)</code> automatically.
                    </div>
                </section>

                {/* ─── JOINS ─── */}
                <section id="joins" className="docs-section">
                    <h2 className="docs-h2">JOIN</h2>

                    <h3 className="docs-h3">join / leftJoin / rightJoin</h3>
                    <Code>{`// INNER JOIN (default)
db('artifacts').as('a')
    .join('users u', 'a.uploadedBy', 'u.id')
    .select('a.title', 'u.firstName AS uploaderName')

// LEFT JOIN — include rows with no match
db('users').as('u')
    .leftJoin('profiles p', 'u.id', 'p.userId')
    .select('u.email', 'p.bio')

// RIGHT JOIN
db('orders').rightJoin('products p', 'orders.productId', 'p.id')

// Table alias in join string
db('items').join('categories AS cat', 'items.categoryId', 'cat.id')
// or shorthand without AS
db('items').join('categories cat', 'items.categoryId', 'cat.id')`}</Code>

                    <h3 className="docs-h3">joinRaw</h3>
                    <Code>{`db('artifacts').as('a')
    .joinRaw(
        'INNER JOIN tags t ON t.artifactId = a.id AND t.active = 1'
    )
    .select('a.id', 'a.title')`}</Code>
                </section>

                {/* ─── ORDERING ─── */}
                <section id="ordering" className="docs-section">
                    <h2 className="docs-h2">ORDER BY / GROUP BY / LIMIT / OFFSET</h2>

                    <h3 className="docs-h3">orderBy(column, direction?)</h3>
                    <Code>{`db('items').orderBy('createdAt')            // ASC (default)
db('items').orderBy('title', 'desc')       // DESC
db('items').orderBy('status').orderBy('createdAt', 'desc') // multi-sort`}</Code>

                    <h3 className="docs-h3">groupBy(...columns)</h3>
                    <Code>{`const stats = await db('uploads')
    .select('userId', 'db().raw("COUNT(*) AS total")')
    .groupBy('userId')
    .orderBy('total', 'desc');`}</Code>

                    <h3 className="docs-h3">limit / offset / skip</h3>
                    <Code>{`// Page 3, 20 items per page
const page   = 3;
const limit  = 20;
const offset = (page - 1) * limit;   // 40

const rows = await db('items')
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .offset(offset);   // .skip(offset) is an alias`}</Code>
                </section>

                {/* ─── INSERT ─── */}
                <section id="insert" className="docs-section">
                    <h2 className="docs-h2">insert(data)</h2>
                    <Method
                        sig=".insert(data: object): Promise<{ affectedRows, id }>"
                        returns="Promise<{ affectedRows: number, id: number }>"
                        desc="Inserts a single row. A uuid is automatically generated and injected if the data object does not include one. Date values are normalised to MySQL DATETIME format."
                    />
                    <Code>{`// Basic insert — uuid generated automatically
const result = await db('artifacts').insert({
    title:      'Survey Photo 001',
    mimeType:   'image/jpeg',
    uploadedBy: userId,
    status:     'active'
});
console.log(result.id);          // MySQL insertId
console.log(result.affectedRows); // 1

// Supply your own UUID
const result2 = await db('items').insert({
    uuid:  crypto.randomUUID(),
    name:  'Custom Item',
    value: 42
});

// DateTime values are auto-normalised — pass JS Date or ISO string
await db('events').insert({
    title:     'Conference',
    startsAt:  new Date(),                    // → "2025-04-13 09:00:00"
    endsAt:    '2025-04-13T17:00:00.000Z'    // → "2025-04-13 17:00:00"
});`}</Code>
                </section>

                {/* ─── UPDATE ─── */}
                <section id="update" className="docs-section">
                    <h2 className="docs-h2">update(data)</h2>
                    <Method
                        sig=".where(...).update(data: object): Promise<{ affectedRows, id }>"
                        returns="Promise<{ affectedRows: number, id: number }>"
                        desc="Updates rows matching the WHERE clause. Always chain a WHERE clause before calling update() to avoid updating all rows."
                    />
                    <Code>{`// Update a single record by UUID
const result = await db('artifacts')
    .where('uuid', artifactId)
    .update({
        title:     'Renamed Photo',
        updatedAt: new Date()
    });

console.log(result.affectedRows); // rows changed

// Conditional update — only if active
await db('users')
    .where('id', userId)
    .where('status', 'active')
    .update({ lastLoginAt: new Date() });

// Update multiple rows
await db('sessions')
    .where('userId', userId)
    .update({ expiresAt: new Date() });`}</Code>
                    <div className="docs-callout docs-callout-warn">
                        Always include a <code className="docs-inline-code">.where()</code> clause. Without one,{' '}
                        <code className="docs-inline-code">update()</code> will update <strong>every row</strong> in the table.
                    </div>
                </section>

                {/* ─── DELETE ─── */}
                <section id="delete" className="docs-section">
                    <h2 className="docs-h2">delete()</h2>
                    <Method
                        sig=".where(...).delete(): Promise<{ affectedRows, id }>"
                        returns="Promise<{ affectedRows: number, id: 0 }>"
                        desc="Deletes rows matching the WHERE clause. Returns the affected row count."
                    />
                    <Code>{`// Delete a single record
await db('artifacts')
    .where('uuid', artifactId)
    .delete();

// Bulk delete — clear expired sessions
await db('sessions')
    .where('expiresAt', '<', new Date())
    .delete();

// Scoped delete — only the current user's own drafts
await db('drafts')
    .where('userId', req.userId)
    .where('status', 'draft')
    .delete();`}</Code>
                    <div className="docs-callout docs-callout-warn">
                        Always include a <code className="docs-inline-code">.where()</code> clause. Calling{' '}
                        <code className="docs-inline-code">.delete()</code> with no filter will delete all rows.
                    </div>
                </section>

                {/* ─── RETURNING ─── */}
                <section id="returning" className="docs-section">
                    <h2 className="docs-h2">returning(...columns)</h2>
                    <Method
                        sig=".update(data).returning(...cols): Promise<row[]>"
                        returns="Promise<row[]>"
                        desc="MySQL 8+ only. Appends a RETURNING clause so the query returns the modified rows rather than just metadata."
                    />
                    <Code>{`// Get the updated row back immediately
const [updated] = await db('artifacts')
    .where('uuid', artifactId)
    .update({ status: 'archived', archivedAt: new Date() })
    .returning('uuid', 'title', 'status', 'archivedAt');

console.log(updated.status); // 'archived'`}</Code>
                </section>

                {/* ─── CONVENIENCE ─── */}
                <section id="convenience" className="docs-section">
                    <h2 className="docs-h2">first() / count()</h2>

                    <h3 className="docs-h3">first()</h3>
                    <Method
                        sig=".first(): Promise<row | null>"
                        returns="Promise<object | null>"
                        desc="Automatically appends LIMIT 1 and returns the first row as a plain object, or null if no rows matched."
                    />
                    <Code>{`const user = await db('users').where('email', email).first();

if (!user) {
    return res.status(404).json({ msg: 'User not found' });
}

// Works with all WHERE / JOIN combinations
const item = await db('artifacts').as('a')
    .leftJoin('users u', 'a.uploadedBy', 'u.id')
    .select('a.*', 'u.firstName AS uploaderName')
    .where('a.uuid', artifactId)
    .where('a.status', 'active')
    .first();`}</Code>

                    <h3 className="docs-h3">count(alias?)</h3>
                    <Method
                        sig=".count(alias?: string): Promise<number>"
                        returns="Promise<number>"
                        desc='Replaces SELECT with COUNT(*) and returns the integer result. Optional alias defaults to "count".'
                    />
                    <Code>{`// Total active users
const total = await db('users').where('status', 'active').count();

// With custom alias
const pending = await db('artifacts').where('status', 'pending').count('total');

// Useful for pagination
const [rows, total] = await Promise.all([
    db('items').orderBy('createdAt', 'desc').limit(20).offset(offset),
    db('items').count()
]);`}</Code>
                </section>

                {/* ─── RAW ─── */}
                <section id="raw" className="docs-section">
                    <h2 className="docs-h2">raw()</h2>
                    <p>Three ways to run raw SQL, in order of preference:</p>
                    <Code>{`// 1. Instance raw — scoped to the current db()'s pool
const rows = await db().raw(
    'SELECT a.*, u.firstName FROM artifacts a JOIN users u ON a.uploadedBy = u.id WHERE a.status = ?',
    ['active']
);

// 2. Static raw — same pool, cleaner syntax
const [result] = await db.raw(
    'UPDATE items SET viewCount = viewCount + 1 WHERE uuid = ?',
    [itemId]
);

// 3. SqlExecutor.run — low-level, used inside transactions
await executor.run(
    'INSERT INTO audit_log (userId, action) VALUES (?, ?)',
    [userId, 'login']
);`}</Code>
                    <div className="docs-callout docs-callout-info">
                        Prefer the fluent builder over raw SQL. Reserve raw for complex queries
                        (subqueries, window functions, multi-table expressions) that the builder can't express cleanly.
                    </div>
                </section>

                {/* ─── TRANSACTION ─── */}
                <section id="transaction" className="docs-section">
                    <h2 className="docs-h2">transaction(handler)</h2>
                    <Method
                        sig="transaction(handler: (trx: SqlExecutor) => Promise<T>): Promise<T>"
                        returns="Promise<T>"
                        desc="Wraps multiple queries in a single atomic MySQL transaction. Commits on success, rolls back on any thrown error. The handler receives a SqlExecutor — use trx.table('foo') the same way you use db('foo')."
                    />
                    <Code>{`import { transaction } from './services/coreServices.js';

// Example: create an artifact with its associated tags atomically
const artifact = await transaction(async trx => {

    // Insert parent record
    const { id: artifactId } = await trx.table('artifacts').insert({
        title:      req.body.title,
        mimeType:   req.body.mimeType,
        uploadedBy: req.userId,
    });

    // Insert related records using the new ID
    for (const tagName of req.body.tags) {
        await trx.table('artifact_tags').insert({
            artifactId,
            name: tagName
        });
    }

    // Update a counter
    await trx.table('users')
        .where('id', req.userId)
        .update({ uploadCount: db().raw('uploadCount + 1') });

    // Return the new artifact for the response
    return trx.table('artifacts').where('id', artifactId).first();
});

res.json({ data: artifact });`}</Code>
                    <div className="docs-callout docs-callout-warn">
                        <strong>Always use <code className="docs-inline-code">trx.table()</code> inside the handler</strong> — never call{' '}
                        <code className="docs-inline-code">db()</code> inside a transaction. Using{' '}
                        <code className="docs-inline-code">db()</code> would run on a different connection and won't
                        participate in the rollback.
                    </div>
                    <h3 className="docs-h3">Rules</h3>
                    <ul className="docs-list">
                        <li>The tenant context must be active (i.e., called from inside an authenticated request handler)</li>
                        <li>Throws <code className="docs-inline-code">Error: transaction() called without tenant db context</code> in scripts — use <code className="docs-inline-code">tenantExecutor()</code> instead</li>
                        <li>Rollback happens automatically — you don't need try/catch inside the handler</li>
                        <li>The return value of the handler is the resolved value of the <code className="docs-inline-code">transaction()</code> call</li>
                    </ul>
                </section>

                {/* ─── DBSEARCH ─── */}
                <section id="dbSearch" className="docs-section">
                    <h2 className="docs-h2">dbSearch(params)</h2>
                    <Method
                        sig="dbSearch({ table, column, search?, page?, limit? }): Promise<{ rows, page, limit }>"
                        returns="Promise<{ rows: row[], page: number, limit: number }>"
                        desc="Performs a paginated LIKE search on a single column. Useful for admin list pages, autocomplete APIs, and search bars."
                    />
                    <ParamTable rows={[
                        ['table',  'string', '—',     'Table to search'],
                        ['column', 'string', '—',     'Column to apply LIKE against'],
                        ['search', 'string', '""',    'Search string — wrapped as %…%'],
                        ['page',   'number', '1',     'Page number (1-based)'],
                        ['limit',  'number', '100',   'Maximum rows per page'],
                    ]} />
                    <Code>{`import { dbSearch } from './services/coreServices.js';

// Search users by email
const { rows, page, limit } = await dbSearch({
    table:  'users',
    column: 'email',
    search: req.body.search,  // e.g. "john" → LIKE '%john%'
    page:   req.body.page  ?? 1,
    limit:  req.body.limit ?? 20
});

res.json({ data: { rows, page, limit, count: rows.length } });`}</Code>
                </section>

                {/* ─── POOL MANAGEMENT ─── */}
                <section id="pool" className="docs-section">
                    <h2 className="docs-h2">Pool Management</h2>
                    <p>These functions are for advanced scenarios — scripts, background jobs, or onboarding flows
                    where the tenant context is not set by the request middleware.</p>

                    <h3 className="docs-h3">tenantExecutor(dbName)</h3>
                    <Method
                        sig="tenantExecutor(dbName: string): SqlExecutor"
                        returns="SqlExecutor"
                        desc="Creates a SqlExecutor directly from a database name, bypassing context. Use in background jobs and CLI scripts."
                    />
                    <Code>{`import { tenantExecutor } from './services/databaseService.js';

// Background job — no request context
const executor = tenantExecutor('acme_db');
const overdue  = await executor.table('tasks')
    .where('dueAt', '<', new Date())
    .where('status', 'pending')
    .select('id', 'title', 'assignedTo');`}</Code>

                    <h3 className="docs-h3">tenantCache(subdomain, dbName)</h3>
                    <Method
                        sig="tenantCache(subdomain: string, dbName: string): Pool"
                        returns="mysql2 Pool"
                        desc="Returns (or creates) a pool keyed by subdomain. Used to pre-warm pools during tenant resolution."
                    />
                    <Code>{`const pool = tenantCache('acme', 'acme_artifacts_db');`}</Code>

                    <h3 className="docs-h3">getTenantDb(tenantId, dbName)</h3>
                    <Method
                        sig="getTenantDb(tenantId: string, dbName: string): Pool"
                        returns="mysql2 Pool"
                        desc="Returns a pool bound to dbName. The tenantId parameter is not used for pool keying — dbName drives it."
                    />
                    <Code>{`const pool = getTenantDb(tenant.id, tenant.dbName);`}</Code>

                    <h3 className="docs-h3">getConnection(dbName?)</h3>
                    <Method
                        sig="getConnection(dbName?: string | null): Promise<Connection>"
                        returns="Promise<mysql2 Connection>"
                        desc="Creates a one-off non-pooled connection. Caller must call .end(). Use for schema operations, CREATE DATABASE, or multi-statement admin SQL."
                    />
                    <Code>{`import { getConnection } from './services/databaseService.js';

// Schema migration
const conn = await getConnection('acme_db');
try {
    await conn.execute('ALTER TABLE users ADD COLUMN phone VARCHAR(20) DEFAULT NULL');
    await conn.execute('CREATE INDEX idx_users_phone ON users(phone)');
} finally {
    await conn.end();  // Always release
}

// Multi-statement SQL (requires multipleStatements: true — built in)
const conn2 = await getConnection();
await conn2.execute(\`
    CREATE DATABASE IF NOT EXISTS \\\`new_tenant_db\\\`;
    USE \\\`new_tenant_db\\\`;
\`);
await conn2.end();`}</Code>
                </section>

                {/* ─── TYPE HANDLING ─── */}
                <section id="types" className="docs-section">
                    <h2 className="docs-h2">Type Handling</h2>

                    <h3 className="docs-h3">UUID Columns (BINARY 16)</h3>
                    <p>
                        Any column named <code className="docs-inline-code">uuid</code>, ending in{' '}
                        <code className="docs-inline-code">Id</code> (e.g. <code className="docs-inline-code">userId</code>,{' '}
                        <code className="docs-inline-code">artifactId</code>), or ending in{' '}
                        <code className="docs-inline-code">By</code> (e.g. <code className="docs-inline-code">createdBy</code>,{' '}
                        <code className="docs-inline-code">deletedBy</code>) receives automatic conversion:
                    </p>
                    <ul className="docs-list">
                        <li><strong>Reads:</strong> BINARY(16) buffer → dashed UUID string</li>
                        <li><strong>Writes (WHERE/INSERT/UPDATE):</strong> dashed UUID string → BINARY(16) buffer</li>
                    </ul>
                    <Code>{`// You always work with strings — conversion is invisible
const artifact = await db('artifacts').where('uuid', '550e8400-e29b-41d4-a716-446655440000').first();
// Internally: converts string → Buffer before binding

await db('artifacts').insert({
    uploadedBy: '550e8400-e29b-41d4-a716-446655440000'
    // Internally: converts string → Buffer
});

// Returned row
console.log(artifact.uuid);        // '550e8400-e29b-41d4-a716-446655440000'
console.log(artifact.uploadedBy);  // '550e8400-e29b-41d4-a716-446655440000'`}</Code>

                    <h3 className="docs-h3">DateTime Normalisation</h3>
                    <p>Date values are automatically normalised to MySQL <code className="docs-inline-code">YYYY-MM-DD HH:MM:SS</code> format on INSERT and UPDATE:</p>
                    <Code>{`// All three produce the same MySQL value
await db('events').insert({ startsAt: new Date() });
await db('events').insert({ startsAt: '2025-04-13T09:00:00.000Z' });
await db('events').insert({ startsAt: '2025-04-13 09:00:00' });
// → "2025-04-13 09:00:00" in all cases

// Non-date strings pass through unchanged
await db('items').insert({ code: 'ABC-123' }); // → 'ABC-123'`}</Code>
                </section>

            </main>
        </div>
    );
}
