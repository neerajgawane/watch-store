export default function Loading() {
  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-16 animate-pulse space-y-6">
      <div className="h-4 w-32 bg-[#ECEAE6]" />
      <div className="h-10 w-64 bg-[#ECEAE6]" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="space-y-3">
            <div className="aspect-[4/4.3] bg-[#F2F0EC]" />
            <div className="h-3.5 w-3/4 bg-[#ECEAE6]" />
            <div className="h-3.5 w-1/3 bg-[#ECEAE6]" />
          </div>
        ))}
      </div>
    </div>
  );
}
