import { Router } from 'express';

const router = Router();

const HONEYCOMB_API_KEY = process.env.HONEYCOMB_API_KEY || 'BWosFU5HgGYf8lZpVcuQ2B';
const HONEYCOMB_API_ENDPOINT = 'https://api.honeycomb.io';

// Proxy signed query URLs
router.get('/api/honeycomb/query', async (req, res) => {
  const url = req.query.url as string;

  if (!url) {
    return res.status(400).json({ error: 'Missing url parameter' });
  }

  try {
    const response = await fetch(url, {
      headers: {
        'X-Honeycomb-Team': HONEYCOMB_API_KEY,
      },
    });

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Honeycomb query proxy error:', error);
    res.status(500).json({ error: 'Failed to fetch query results' });
  }
});

// Create and run query via Honeycomb API
router.post('/api/honeycomb/run', async (req, res) => {
  const { dataset, calculations, breakdowns, filters, time_range } = req.body;

  if (!dataset) {
    return res.status(400).json({ error: 'Missing dataset' });
  }

  try {
    // Create query
    const querySpec = {
      calculations,
      breakdowns,
      filters,
      time_range: time_range || {
        start_time: Date.now() - 3600000, // Last hour
        end_time: Date.now(),
      },
    };

    const createResponse = await fetch(
      `${HONEYCOMB_API_ENDPOINT}/1/queries/${dataset}`,
      {
        method: 'POST',
        headers: {
          'X-Honeycomb-Team': HONEYCOMB_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(querySpec),
      }
    );

    if (!createResponse.ok) {
      const errorText = await createResponse.text();
      console.error('Honeycomb create query error:', errorText);
      return res.status(createResponse.status).json({
        error: 'Failed to create query',
        details: errorText,
      });
    }

    const createData = await createResponse.json();
    const queryId = createData.id;

    // Step 2: Create a query result (POST to start execution)
    const resultCreateResponse = await fetch(
      `${HONEYCOMB_API_ENDPOINT}/1/query_results/${dataset}`,
      {
        method: 'POST',
        headers: {
          'X-Honeycomb-Team': HONEYCOMB_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query_id: queryId }),
      }
    );

    if (!resultCreateResponse.ok) {
      const errorText = await resultCreateResponse.text();
      console.error('Honeycomb create query result error:', errorText);
      return res.status(resultCreateResponse.status).json({
        error: 'Failed to create query result',
        details: errorText,
      });
    }

    const resultCreateData = await resultCreateResponse.json();
    const resultId = resultCreateData.id;

    // Step 3: Poll for results (GET with result ID)
    let attempts = 0;
    const maxAttempts = 30;

    while (attempts < maxAttempts) {
      const resultsResponse = await fetch(
        `${HONEYCOMB_API_ENDPOINT}/1/query_results/${dataset}/${resultId}`,
        {
          headers: {
            'X-Honeycomb-Team': HONEYCOMB_API_KEY,
          },
        }
      );

      const resultsData = await resultsResponse.json();

      if (resultsData.complete) {
        return res.json(resultsData);
      }

      // Wait 500ms before next poll
      await new Promise(resolve => setTimeout(resolve, 500));
      attempts++;
    }

    res.status(504).json({ error: 'Query timeout' });
  } catch (error) {
    console.error('Honeycomb run query error:', error);
    res.status(500).json({ error: 'Failed to run query' });
  }
});

export default router;
