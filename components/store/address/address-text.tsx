import type { AddressValues } from "./address-form";

/** An address as the lines printed on a parcel. */
export function AddressText({ address }: { address: AddressValues }) {
  return (
    <address className="text-sm leading-relaxed not-italic">
      <span className="font-medium">{address.fullName}</span>
      <br />
      {address.line1}
      {address.line2 && (
        <>
          <br />
          {address.line2}
        </>
      )}
      {address.landmark && (
        <>
          <br />
          Near {address.landmark}
        </>
      )}
      <br />
      {address.city}, {address.state} {address.pincode}
      <br />
      <span className="text-muted-foreground">Mobile: {address.phone}</span>
    </address>
  );
}
