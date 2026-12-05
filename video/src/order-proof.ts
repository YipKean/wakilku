import run from '../public/order-demo/receipt.json';

const review=run.telegram.find(message=>message.buttons?.includes('Publish this listing'))?.text;
const published=run.telegram.find(message=>message.text?.startsWith('Catalogue recorded published'))?.text;
const [reportTitle,window]=run.seller_report.split('\n');
if (!review || !published || !run.setup.claimed || run.setup.shown_product_count!==0 ||
    run.buyer.id!==run.replay.after_replay_id || !run.seller_report.includes(run.buyer.id) ||
    !run.replay.matching_receipts || run.replay.stored_requests!==1 || run.replay.submissions!==2 ||
    run.buyer.status!=='requested' || run.buyer.quantity!==1 || run.buyer.total_minor!==2800) {
  throw new Error('The order demo requires a matching publication, buyer receipt, retry and seller report.');
}
const [publishTitle,publishTerms]=review.split('\n');
export const orderProof={id:run.buyer.id,totalSen:run.buyer.total_minor,status:run.buyer.status,publishTitle,publishTerms,published,reportTitle,window};
