"use client";

import { Search, SearchX } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { searchMaterials } from "@/lib/materials";
import { MaterialList } from "./material-list";

export function MaterialBrowser() {
  const [query, setQuery] = useState("");
  const results = searchMaterials(query);

  return (
    <Card>
      <CardHeader>
        <label className="relative block max-w-sm">
          <span className="sr-only">Search sample materials</span>
          <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />
          <Input
            className="pl-10"
            type="search"
            placeholder="Filter by title, course or file type"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </CardHeader>
      <CardContent>
        <p role="status" className="sr-only">
          {results.length} results
        </p>
        {results.length > 0 ? (
          <MaterialList items={results} />
        ) : (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <SearchX className="size-8 text-primary" />
            <h2 className="text-xl">No matching materials</h2>
            <p className="text-sm text-muted-foreground">Try a course name like Psychology.</p>
            <Button variant="outline" onClick={() => setQuery("")}>
              Clear search
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
