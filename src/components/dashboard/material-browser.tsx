"use client";

import { Search, SearchX } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { materials } from "@/lib/demo";
import { MaterialList } from "./material-list";

export function MaterialBrowser() {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const results = materials.filter(({ title, course }) =>
    [title, course].some((value) => value.toLowerCase().includes(normalized)),
  );

  return (
    <Card>
      <CardHeader>
        <label className="relative block max-w-sm">
          <span className="sr-only">Search sample materials</span>
          <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />
          <Input
            className="pl-10"
            type="search"
            placeholder="Search by title or course"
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
