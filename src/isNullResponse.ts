/**
 * @param response the response from fetch()
 * @returns true if the response is a "null response" where we successfully talked to the
 * source, but the source has no data for us.
 */
const isNullResponse = (response: Response): boolean => (
    // can't access, eg. due to expired/missing project token
    response.status === 403 ||

    // assets does not exist
    // assets.scratch.mit.edu also returns 503 for missing assets
    response.status === 404 ||
    response.status === 503
);

export default isNullResponse;
